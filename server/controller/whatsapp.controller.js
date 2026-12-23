const axios = require("axios");
const Lead = require("../models/lead.models");
const WhatsAppMessage = require("../models/whatsappMessage.models");
const WhatsAppCampaign = require("../models/whatsappCampaign.models");
const {
  normalizePhoneNumber,
  sendTemplateMessage,
  sendSessionTextMessage,
  sendDocumentMessage,
} = require("../services/whatsapp.service");
const { processScheduledFollowUps } = require("../services/whatsappAutomation.service");
const {
  startBulkCampaign,
  getCampaignsList,
  getCampaignDetail,
  getWhatsAppAnalytics,
  cancelScheduledCampaign,
} = require("../services/whatsappCampaign.service");

/**
 * 1. Meta Webhook Verification (Handshake)
 */
const verifyWebhook = (req, res) => {
  try {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    const verifyToken =
      process.env.META_WA_VERIFY_TOKEN || "bhuvi_crm_secret_webhook_verify_token_2026";

    if (mode && token) {
      if (mode === "subscribe" && token === verifyToken) {
        console.log("[WhatsApp Webhook] Handshake verified successfully.");
        return res.status(200).send(challenge);
      }
      return res.status(403).json({ error: "Verification token mismatch" });
    }

    return res.status(400).json({ error: "Missing webhook query parameters" });
  } catch (error) {
    console.error("[WhatsApp Webhook Verify Error]", error);
    return res.status(500).json({ error: "Internal server error during verification" });
  }
};

/**
 * 2. Meta Webhook Ingestion (Statuses & Inbound Messages)
 */
const handleWebhook = async (req, res) => {
  // Always acknowledge immediately with 200 within 3 seconds as required by Meta
  res.status(200).send("EVENT_RECEIVED");

  try {
    const body = req.body;
    console.log("[WhatsApp Webhook] Incoming Webhook Event:", JSON.stringify(body, null, 2));

    if (!body || body.object !== "whatsapp_business_account") {
      console.warn("[WhatsApp Webhook] Ignored non-WhatsApp event:", body?.object);
      return;
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value;
        if (!value) continue;

        // A. Handle Outbound Message Status Updates (sent, delivered, read, failed)
        if (Array.isArray(value.statuses) && value.statuses.length > 0) {
          for (const statusObj of value.statuses) {
            const wamId = statusObj.id;
            const status = statusObj.status; // 'sent' | 'delivered' | 'read' | 'failed'

            console.log(`[WhatsApp Webhook] Status update: ${wamId} -> ${status}`);

            const updateData = { status };
            if (statusObj.errors && statusObj.errors.length > 0) {
              updateData.error = {
                code: statusObj.errors[0].code,
                message: statusObj.errors[0].title || statusObj.errors[0].message,
                error_data: statusObj.errors[0],
              };
              console.error(`[WhatsApp Webhook] Status error detail:`, statusObj.errors[0]);
            }

            const updatedMsg = await WhatsAppMessage.findOneAndUpdate(
              { wamId },
              updateData,
              { returnDocument: "after" }
            );

            // Also sync status in WhatsAppCampaign if message was part of a bulk campaign
            await WhatsAppCampaign.updateOne(
              { "recipients.wamId": wamId },
              { $set: { "recipients.$.status": status } }
            );

            if (!updatedMsg) {
              console.warn(
                `[WhatsApp Webhook] No message found with wamId ${wamId} to update status to ${status}`
              );
            } else {
              console.log(
                `[WhatsApp Webhook] Successfully updated message ${wamId} status to: ${status}`
              );
            }
          }
        }

        // B. Handle Inbound Customer Messages
        if (Array.isArray(value.messages) && value.messages.length > 0) {
          for (const msg of value.messages) {
            const senderWaId = msg.from; // e.g. "919876543210"
            const digitsOnly = senderWaId.replace(/\D/g, "");
            const last10Digits = digitsOnly.slice(-10);

            console.log(
              `[WhatsApp Webhook] Inbound message from ${senderWaId} (last10: ${last10Digits})`
            );

            // Match with existing Lead by last 10 digits
            const lead = await Lead.findOne({
              $or: [
                { "contact.whatsapp": { $regex: last10Digits } },
                { "contact.phoneNo": { $regex: last10Digits } },
              ],
            });

            console.log(`[WhatsApp Webhook] Matching lead:`, lead ? `${lead.name} (${lead._id})` : "None");

            let contentText = "";
            let mediaUrl = "";

            if (msg.type === "text" && msg.text) {
              contentText = msg.text.body;
            } else if (msg.type === "document" && msg.document) {
              contentText = msg.document.caption || `[Document: ${msg.document.filename || "file"}]`;
            } else if (msg.type === "image" && msg.image) {
              contentText = msg.image.caption || "[Image]";
            } else if (msg.type === "interactive") {
              contentText =
                msg.interactive?.button_reply?.title ||
                msg.interactive?.list_reply?.title ||
                "[Interactive Selection]";
            } else {
              contentText = `[Received ${msg.type || "message"}]`;
            }

            // Record inbound message in database
            const createdInbound = await WhatsAppMessage.create({
              leadId: lead ? lead._id : null,
              waId: senderWaId,
              direction: "inbound",
              messageType: msg.type || "text",
              wamId: msg.id,
              content: {
                text: contentText,
                mediaUrl,
              },
              status: "delivered",
            });

            console.log(`[WhatsApp Webhook] Created inbound message in DB:`, createdInbound._id);

            // If lead found, automatically log interaction in lead's timeline
            if (lead) {
              lead.followUps.push({
                date: new Date(),
                type: "whatsapp",
                note: `WhatsApp reply: ${contentText}`,
              });
              lead.lastContactedAt = new Date();
              await lead.save();
              console.log(`[WhatsApp Webhook] Appended reply to lead follow-ups.`);
            }
          }
        }
      }
    }
  } catch (error) {
    console.error("[WhatsApp Webhook Processing Error]", error);
  }
};

/**
 * 3. Send Message to Lead (Called from CRM Frontend)
 */
const sendLeadMessage = async (req, res) => {
  try {
    const {
      leadId,
      messageType = "template",
      templateName,
      headerParameters = [],
      parameters = [],
      languageCode = "en_US",
      text,
      documentUrl,
      filename,
      caption,
    } = req.body;

    if (!leadId) {
      return res.status(400).json({ error: "leadId is required" });
    }

    const lead = await Lead.findById(leadId);
    if (!lead) {
      return res.status(404).json({ error: "Lead not found" });
    }

    // Determine target WhatsApp phone number
    const targetPhone =
      lead.contact?.whatsapp || lead.contact?.phoneNo;
    if (!targetPhone) {
      return res
        .status(400)
        .json({ error: "Lead does not have a valid WhatsApp or contact number" });
    }

    const normalizedTo = normalizePhoneNumber(targetPhone);
    let metaResponse = null;
    let savedContent = {};

    if (messageType === "template") {
      if (!templateName) {
        return res
          .status(400)
          .json({ error: "templateName is required for template messages" });
      }

      metaResponse = await sendTemplateMessage({
        to: normalizedTo,
        templateName,
        languageCode,
        headerParameters,
        parameters,
      });

      const allArgs = [...headerParameters, ...parameters];
      savedContent = {
        text: `Template: ${templateName} | Args: [${allArgs.join(", ")}]`,
      };
    } else if (messageType === "text") {
      if (!text || !text.trim()) {
        return res
          .status(400)
          .json({ error: "Message text is required for session text messages" });
      }

      metaResponse = await sendSessionTextMessage({
        to: normalizedTo,
        text,
      });

      savedContent = { text };
    } else if (messageType === "document") {
      if (!documentUrl) {
        return res.status(400).json({ error: "documentUrl is required" });
      }

      metaResponse = await sendDocumentMessage({
        to: normalizedTo,
        documentUrl,
        filename,
        caption,
      });

      savedContent = {
        mediaUrl: documentUrl,
        fileName: filename,
        caption,
        text: caption || filename,
      };
    } else {
      return res.status(400).json({ error: `Unsupported messageType: ${messageType}` });
    }

    // Extract Meta WhatsApp Message ID (wamid)
    const wamId =
      metaResponse?.messages && metaResponse.messages[0]
        ? metaResponse.messages[0].id
        : undefined;

    // Save outbound message to WhatsApp audit trail
    const createdMsg = await WhatsAppMessage.create({
      leadId: lead._id,
      waId: normalizedTo,
      direction: "outbound",
      messageType,
      wamId,
      templateName: messageType === "template" ? templateName : undefined,
      content: savedContent,
      status: "sent",
      sentBy: req.user ? req.user._id : undefined,
    });

    // Auto-record interaction in lead follow-ups
    lead.followUps.push({
      date: new Date(),
      type: "whatsapp",
      note: `Sent WhatsApp ${
        messageType === "template" ? `(${templateName})` : ""
      }: ${savedContent.text || "Document"}`,
    });
    lead.lastContactedAt = new Date();
    await lead.save();

    return res.status(200).json({
      success: true,
      message: "WhatsApp message dispatched successfully",
      data: createdMsg,
    });
  } catch (error) {
    console.error("[Send WhatsApp Message Error]", error?.response?.data || error);
    const metaError = error?.response?.data?.error;
    return res.status(500).json({
      error: metaError?.message || error.message || "Failed to send WhatsApp message",
      details: metaError || null,
    });
  }
};

/**
 * 4. Get WhatsApp Message History for a Lead
 */
const getLeadWhatsAppHistory = async (req, res) => {
  try {
    const { leadId } = req.params;
    if (!leadId) {
      return res.status(400).json({ error: "leadId parameter is required" });
    }

    const lead = await Lead.findById(leadId);
    if (!lead) {
      return res.status(404).json({ error: "Lead not found" });
    }

    const rawPhone = lead.contact?.whatsapp || lead.contact?.phoneNo;
    const digitsOnly = rawPhone ? String(rawPhone).replace(/\D/g, "") : "";
    const last10 = digitsOnly.slice(-10);

    // Search either by leadId OR matching phone number (with country code or last 10 digits)
    const orConditions = [{ leadId: lead._id }];
    if (last10) {
      orConditions.push({ waId: { $regex: last10 } });
    }

    const messages = await WhatsAppMessage.find({ $or: orConditions })
      .sort({ createdAt: 1 })
      .populate("sentBy", "name email");

    return res.status(200).json({
      success: true,
      leadId: lead._id,
      count: messages.length,
      messages,
    });
  } catch (error) {
    console.error("[Get WhatsApp History Error]", error);
    return res.status(500).json({
      error: "Failed to fetch WhatsApp history",
      details: error.message,
    });
  }
};

/**
 * 5. Get List of Available CRM Templates from Meta Account
 */
const getAvailableTemplates = async (req, res) => {
  try {
    const wabaId = process.env.META_WA_WABA_ID;
    const token = process.env.META_WA_ACCESS_TOKEN;
    const version = process.env.META_WA_API_VERSION || "v21.0";

    if (!wabaId || !token) {
      return res.status(400).json({
        success: false,
        error: "Meta WABA credentials (META_WA_WABA_ID, META_WA_ACCESS_TOKEN) are not configured in .env",
        templates: [],
      });
    }

    // Fetch APPROVED templates directly from Meta WhatsApp Business Account
    const response = await axios.get(
      `https://graph.facebook.com/${version}/${wabaId}/message_templates`,
      {
        params: { status: "APPROVED", limit: 100 },
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      }
    );

    const rawTemplates = response.data?.data || [];
    const templates = rawTemplates.map((t) => {
      const headerComponent = (t.components || []).find(
        (c) => c.type === "HEADER" && c.format === "TEXT"
      );
      const headerText = headerComponent ? headerComponent.text : "";
      const headerMatches = headerText.match(/\{\{(\d+)\}\}/g) || [];
      const headerExamples = headerComponent?.example?.header_text || [];

      const bodyComponent = (t.components || []).find((c) => c.type === "BODY");
      const bodyText = bodyComponent ? bodyComponent.text : "";
      const bodyExamples = bodyComponent?.example?.body_text?.[0] || [];

      // Count variable placeholders like {{1}}, {{2}}
      const matches = bodyText.match(/\{\{(\d+)\}\}/g) || [];

      return {
        name: t.name,
        label: t.name.replace(/_/g, " ").toUpperCase(),
        category: t.category,
        language: t.language,
        headerText,
        headerParamCount: headerMatches.length,
        headerExamples,
        sampleText: bodyText,
        paramCount: matches.length,
        bodyExamples,
      };
    });

    return res.status(200).json({
      success: true,
      templates,
    });
  } catch (error) {
    const errorMsg =
      error?.response?.data?.error?.message || error.message || "Failed to fetch templates from Meta";
    console.error("[Fetch Meta Templates Error]", errorMsg);
    return res.status(500).json({
      success: false,
      error: errorMsg,
      templates: [],
    });
  }
};

/**
 * 6. Manually Trigger Scheduled Daily Follow-ups
 */
const triggerScheduledFollowUps = async (req, res) => {
  try {
    const result = await processScheduledFollowUps();
    return res.status(200).json({
      success: true,
      message: "Scheduled follow-up automation completed successfully",
      data: result,
    });
  } catch (error) {
    console.error("[Manual Trigger Follow-Up Error]", error);
    return res.status(500).json({
      error: "Failed to process scheduled follow-ups",
      details: error.message,
    });
  }
};

/**
 * 7. Create & Start Bulk WhatsApp Campaign
 */
const createBulkCampaign = async (req, res) => {
  try {
    const {
      title,
      templateName,
      languageCode,
      headerParameters,
      parameters,
      leadIds,
      scheduledAt,
    } = req.body;
    const campaign = await startBulkCampaign({
      title,
      templateName,
      languageCode,
      headerParameters,
      parameters,
      leadIds,
      scheduledAt,
      userId: req.user ? req.user._id : undefined,
    });

    const isScheduled = campaign.status === "scheduled";
    return res.status(201).json({
      success: true,
      message: isScheduled
        ? `Campaign scheduled for ${new Date(campaign.scheduledAt).toLocaleDateString()}`
        : "Bulk campaign initiated successfully",
      campaign,
    });
  } catch (error) {
    console.error("[Create Campaign Error]", error);
    return res.status(400).json({
      error: error.message || "Failed to start bulk campaign",
    });
  }
};

/**
 * 8. List Campaigns
 */
const listCampaigns = async (req, res) => {
  try {
    const { page, limit } = req.query;
    const result = await getCampaignsList({ page, limit });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("[List Campaigns Error]", error);
    return res.status(500).json({
      error: "Failed to list campaigns",
      details: error.message,
    });
  }
};

/**
 * 9. Get Campaign Detail
 */
const getCampaignById = async (req, res) => {
  try {
    const campaign = await getCampaignDetail(req.params.id);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }
    return res.status(200).json({ success: true, campaign });
  } catch (error) {
    console.error("[Get Campaign Error]", error);
    return res.status(500).json({
      error: "Failed to get campaign detail",
      details: error.message,
    });
  }
};

/**
 * 10. Get WhatsApp & Campaign Analytics Overview
 */
const getAnalytics = async (req, res) => {
  try {
    const analytics = await getWhatsAppAnalytics();
    return res.status(200).json({ success: true, analytics });
  } catch (error) {
    console.error("[Get WhatsApp Analytics Error]", error);
    return res.status(500).json({
      error: "Failed to fetch WhatsApp analytics",
      details: error.message,
    });
  }
};

/**
 * 11. Cancel a Scheduled Campaign
 */
const cancelCampaign = async (req, res) => {
  try {
    const campaign = await cancelScheduledCampaign(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Scheduled campaign cancelled",
      campaign,
    });
  } catch (error) {
    console.error("[Cancel Campaign Error]", error);
    return res.status(400).json({
      error: error.message || "Failed to cancel scheduled campaign",
    });
  }
};

module.exports = {
  verifyWebhook,
  handleWebhook,
  sendLeadMessage,
  getLeadWhatsAppHistory,
  getAvailableTemplates,
  triggerScheduledFollowUps,
  createBulkCampaign,
  listCampaigns,
  getCampaignById,
  getAnalytics,
  cancelCampaign,
};
