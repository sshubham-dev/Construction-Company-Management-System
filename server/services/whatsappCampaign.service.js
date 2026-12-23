const Lead = require("../models/lead.models");
const User = require("../models/user.models");
const WhatsAppMessage = require("../models/whatsappMessage.models");
const WhatsAppCampaign = require("../models/whatsappCampaign.models");
const whatsappService = require("./whatsapp.service");

// Helper to delay between messages to respect Meta rate limits (e.g. 150ms = ~6-7 msgs/sec)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates and asynchronously processes a bulk WhatsApp campaign.
 */
const startBulkCampaign = async ({
  title,
  templateName,
  languageCode = "en_US",
  headerParameters = [],
  parameters = [],
  leadIds = [],
  scheduledAt = null,
  userId,
}) => {
  if (!title || !templateName) {
    throw new Error("Campaign title and templateName are required.");
  }

  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new Error("No leads selected for campaign.");
  }

  let scheduleDate = null;
  let isScheduledForFuture = false;
  if (scheduledAt) {
    // Handle date-only strings ("YYYY-MM-DD") as 6:00 AM local server time
    const dateOnlyMatch = String(scheduledAt).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const [, y, m, d] = dateOnlyMatch;
      scheduleDate = new Date(Number(y), Number(m) - 1, Number(d), 6, 0, 0, 0);
    } else {
      scheduleDate = new Date(scheduledAt);
    }

    if (isNaN(scheduleDate.getTime())) {
      throw new Error("Invalid scheduled date.");
    }
    if (scheduleDate <= new Date()) {
      throw new Error("Scheduled date must be in the future (after 6:00 AM today).");
    }
    isScheduledForFuture = true;
  }

  // 1. Fetch valid leads with phone numbers
  const leads = await Lead.find({
    _id: { $in: leadIds },
  });

  const validRecipients = [];
  for (const l of leads) {
    const rawPhone = l.contact?.whatsapp || l.contact?.phoneNo;
    if (rawPhone) {
      validRecipients.push({
        lead: l,
        waId: whatsappService.normalizePhoneNumber(rawPhone),
        name: l.name || "Customer",
      });
    }
  }

  if (validRecipients.length === 0) {
    throw new Error("None of the selected leads have a valid phone number.");
  }

  // 2. Create Campaign record in MongoDB
  const campaign = await WhatsAppCampaign.create({
    title,
    templateName,
    languageCode,
    headerParameters,
    parameters,
    status: isScheduledForFuture ? "scheduled" : "processing",
    scheduledAt: scheduleDate || undefined,
    totalRecipients: validRecipients.length,
    sentCount: 0,
    failedCount: 0,
    recipients: validRecipients.map((r) => ({
      leadId: r.lead._id,
      waId: r.waId,
      name: r.name,
      status: "pending",
    })),
    createdBy: userId || undefined,
  });

  // 3. If scheduled for future, wait for cron; otherwise launch immediately
  if (!isScheduledForFuture) {
    processCampaignQueue(campaign._id, validRecipients, {
      templateName,
      languageCode,
      headerParameters,
      parameters,
      title,
      userId,
    }).catch((err) => {
      console.error(`[Campaign Worker Error] Campaign ${campaign._id} failed:`, err);
    });
  } else {
    console.log(
      `[Campaign Scheduler] Campaign '${title}' (${campaign._id}) scheduled for ${scheduleDate.toISOString()}`
    );
  }

  return campaign;
};

/**
 * Background Queue Processor with safe rate limiting
 */
const processCampaignQueue = async (
  campaignId,
  recipients,
  { templateName, languageCode, headerParameters = [], parameters = [], title, userId }
) => {
  console.log(
    `[Campaign Queue] Starting processing for '${title}' (${campaignId}) with ${recipients.length} recipients...`
  );

  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < recipients.length; i++) {
    const { lead, waId, name } = recipients[i];

    // Build personalized parameters for this recipient
    const leadService = lead.requirement?.service || "Construction Services";
    const leadAgent = lead.contactAgent?.name || "Bhuvi Consultants";

    const personalize = (list) =>
      (list || []).map((param) => {
        let val = String(param);
        val = val.replace(/{name}/gi, name);
        val = val.replace(/{service}/gi, leadService);
        val = val.replace(/{agent}/gi, leadAgent);
        return val;
      });

    const personalizedHeaderParams = personalize(headerParameters);
    const personalizedParams = personalize(parameters);

    try {
      // Dispatch via Meta WhatsApp Service
      const metaResponse = await whatsappService.sendTemplateMessage({
        to: waId,
        templateName,
        languageCode,
        headerParameters: personalizedHeaderParams,
        parameters: personalizedParams,
      });

      const wamId =
        metaResponse?.messages && metaResponse.messages[0]
          ? metaResponse.messages[0].id
          : undefined;

      sentCount++;

      // A. Save individual WhatsAppMessage audit trail
      await WhatsAppMessage.create({
        leadId: lead._id,
        waId,
        direction: "outbound",
        messageType: "template",
        wamId,
        templateName,
        content: {
          text: `[Campaign: ${title}] Template: ${templateName} | Args: [${personalizedParams.join(", ")}]`,
        },
        status: "sent",
        sentBy: userId,
      });

      // B. Update recipient status in Campaign
      await WhatsAppCampaign.updateOne(
        { _id: campaignId, "recipients.leadId": lead._id },
        {
          $set: {
            "recipients.$.status": "sent",
            "recipients.$.wamId": wamId,
          },
          $inc: { sentCount: 1 },
        }
      );

      // C. Append interaction to Lead's timeline
      lead.followUps.push({
        date: new Date(),
        type: "whatsapp",
        note: `Bulk Campaign '${title}' dispatched (${templateName})`,
      });
      lead.lastContactedAt = new Date();
      await lead.save();

      console.log(
        `[Campaign Queue] [${i + 1}/${recipients.length}] Sent to ${name} (${waId})`
      );
    } catch (sendError) {
      failedCount++;
      const errorMsg =
        sendError?.response?.data?.error?.message ||
        sendError?.message ||
        "Send failed";

      await WhatsAppCampaign.updateOne(
        { _id: campaignId, "recipients.leadId": lead._id },
        {
          $set: {
            "recipients.$.status": "failed",
            "recipients.$.error": errorMsg,
          },
          $inc: { failedCount: 1 },
        }
      );

      console.warn(
        `[Campaign Queue] [${i + 1}/${recipients.length}] Failed for ${name} (${waId}):`,
        errorMsg
      );
    }

    // Rate limiter delay: 150ms between messages to stay safe within Meta limits
    await sleep(150);
  }

  // Mark campaign completed
  await WhatsAppCampaign.findByIdAndUpdate(campaignId, {
    status: failedCount === recipients.length ? "failed" : "completed",
    completedAt: new Date(),
  });

  console.log(
    `[Campaign Queue] Campaign '${title}' (${campaignId}) completed: ${sentCount} sent, ${failedCount} failed.`
  );
};

/**
 * Fetch all campaigns with pagination & summary
 */
const getCampaignsList = async ({ page = 1, limit = 20 }) => {
  const skip = (Number(page) - 1) * Number(limit);
  const total = await WhatsAppCampaign.countDocuments();
  const campaigns = await WhatsAppCampaign.find()
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit))
    .populate("createdBy", "name email");

  return { total, page: Number(page), limit: Number(limit), campaigns };
};

/**
 * Fetch single campaign details & progress
 */
const getCampaignDetail = async (campaignId) => {
  return await WhatsAppCampaign.findById(campaignId)
    .populate("createdBy", "name email")
    .populate("recipients.leadId", "name contact location status");
};

/**
 * Compute aggregate analytics across all WhatsApp messages and campaigns
 */
const getWhatsAppAnalytics = async () => {
  const [
    totalOutbound,
    totalInbound,
    totalDelivered,
    totalRead,
    totalFailed,
    totalCampaigns,
    campaigns,
  ] = await Promise.all([
    WhatsAppMessage.countDocuments({ direction: "outbound" }),
    WhatsAppMessage.countDocuments({ direction: "inbound" }),
    WhatsAppMessage.countDocuments({
      direction: "outbound",
      status: { $in: ["delivered", "read"] },
    }),
    WhatsAppMessage.countDocuments({ direction: "outbound", status: "read" }),
    WhatsAppMessage.countDocuments({ direction: "outbound", status: "failed" }),
    WhatsAppCampaign.countDocuments(),
    WhatsAppCampaign.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("createdBy", "name email"),
  ]);

  const deliveryRate =
    totalOutbound > 0 ? ((totalDelivered / totalOutbound) * 100).toFixed(1) : 0;
  const readRate =
    totalOutbound > 0 ? ((totalRead / totalOutbound) * 100).toFixed(1) : 0;
  const replyRate =
    totalOutbound > 0 ? ((totalInbound / totalOutbound) * 100).toFixed(1) : 0;

  // Process campaign-specific stats (delivered and read counts for each campaign)
  const campaignsSummary = campaigns.map((c) => {
    const recipients = c.recipients || [];
    const deliveredCount = recipients.filter((r) =>
      ["delivered", "read"].includes(r.status)
    ).length;
    const readCount = recipients.filter((r) => r.status === "read").length;
    const failedCount = recipients.filter((r) => r.status === "failed").length;

    return {
      _id: c._id,
      title: c.title,
      templateName: c.templateName,
      status: c.status,
      totalRecipients: c.totalRecipients || recipients.length,
      sentCount: c.sentCount || 0,
      deliveredCount,
      readCount,
      failedCount,
      deliveryRate:
        c.totalRecipients > 0
          ? ((deliveredCount / c.totalRecipients) * 100).toFixed(1)
          : 0,
      readRate:
        c.totalRecipients > 0
          ? ((readCount / c.totalRecipients) * 100).toFixed(1)
          : 0,
      createdAt: c.createdAt,
      scheduledAt: c.scheduledAt || null,
      createdBy: c.createdBy?.name || "Admin",
    };
  });

  return {
    overview: {
      totalOutbound,
      totalInbound,
      totalDelivered,
      totalRead,
      totalFailed,
      totalCampaigns,
      deliveryRate: Number(deliveryRate),
      readRate: Number(readRate),
      replyRate: Number(replyRate),
    },
    campaigns: campaignsSummary,
  };
};

/**
 * Checks for scheduled campaigns whose scheduledAt <= now and dispatches them
 */
const processScheduledCampaigns = async () => {
  const now = new Date();
  let triggeredCount = 0;

  while (true) {
    // Atomically claim one due scheduled campaign to avoid duplicate runs
    const campaign = await WhatsAppCampaign.findOneAndUpdate(
      {
        status: "scheduled",
        scheduledAt: { $lte: now },
      },
      {
        $set: { status: "processing" },
      },
      { returnDocument: "after" }
    );

    if (!campaign) break;

    triggeredCount++;
    console.log(
      `[Campaign Scheduler] Triggering due campaign '${campaign.title}' (${campaign._id}) scheduled for ${campaign.scheduledAt?.toISOString()}`
    );

    const leadIds = (campaign.recipients || []).map((r) => r.leadId).filter(Boolean);
    const leads = await Lead.find({ _id: { $in: leadIds } });
    const leadMap = new Map(leads.map((l) => [String(l._id), l]));

    const validRecipients = [];
    for (const r of campaign.recipients || []) {
      const leadDoc = leadMap.get(String(r.leadId));
      if (leadDoc && r.waId) {
        validRecipients.push({
          lead: leadDoc,
          waId: r.waId,
          name: r.name || leadDoc.name || "Customer",
        });
      }
    }

    if (validRecipients.length === 0) {
      await WhatsAppCampaign.findByIdAndUpdate(campaign._id, {
        status: "failed",
        completedAt: new Date(),
      });
      continue;
    }

    processCampaignQueue(campaign._id, validRecipients, {
      templateName: campaign.templateName,
      languageCode: campaign.languageCode,
      headerParameters: campaign.headerParameters || [],
      parameters: campaign.parameters || [],
      title: campaign.title,
      userId: campaign.createdBy,
    }).catch((err) => {
      console.error(`[Campaign Scheduler Error] Campaign ${campaign._id} failed:`, err);
    });
  }

  return triggeredCount;
};

/**
 * Cancels a scheduled campaign before it is sent
 */
const cancelScheduledCampaign = async (campaignId) => {
  const campaign = await WhatsAppCampaign.findOneAndUpdate(
    { _id: campaignId, status: "scheduled" },
    { $set: { status: "cancelled" } },
    { returnDocument: "after" }
  );
  if (!campaign) {
    throw new Error("Scheduled campaign not found or already processed.");
  }
  return campaign;
};

module.exports = {
  startBulkCampaign,
  getCampaignsList,
  getCampaignDetail,
  getWhatsAppAnalytics,
  processScheduledCampaigns,
  cancelScheduledCampaign,
};
