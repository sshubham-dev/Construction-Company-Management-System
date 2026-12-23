const Lead = require("../models/lead.models");
const WhatsAppMessage = require("../models/whatsappMessage.models");
const whatsappService = require("./whatsapp.service");

/**
 * Automatic Welcome Message on Lead Creation.
 */
const sendLeadWelcomeWhatsApp = async (lead) => {
  try {
    if (!lead) return null;

    // Check if WhatsApp integration is enabled
    if (process.env.WHATSAPP_ENABLED === "false") {
      console.log("[Auto-Welcome] WhatsApp automation is disabled via WHATSAPP_ENABLED.");
      return null;
    }

    const targetPhone = lead.contact?.whatsapp || lead.contact?.phoneNo;
    if (!targetPhone) {
      console.warn(`[Auto-Welcome] Lead ${lead._id} has no phone/whatsapp number.`);
      return null;
    }

    const templateName = process.env.META_WA_WELCOME_TEMPLATE;
    if (!templateName) {
      console.log(
        "[Auto-Welcome] Skipped: No welcome template configured."
      );
      return null;
    }

    const serviceName = lead.requirement?.service || "Construction & Consulting";
    const leadName = lead.name || "Customer";
    const companyName = lead.companyName || "Bhuvi Consultancy";

    console.log(
      `[Auto-Welcome] Sending welcome template '${templateName}' to ${leadName} (${targetPhone})...`
    );

    // const metaResponse = await whatsappService.sendTemplateMessage({
    //   to: targetPhone,
    //   templateName,
    //   languageCode: "en",
    //   parameters: [companyName, leadName, serviceName],
    // });

    const metaResponse = await whatsappService.sendTemplateMessage({
      to: targetPhone,
      templateName,
      languageCode: "en",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "text",
              text: String(companyName),
            },
          ],
        },
        {
          type: "body",
          parameters: [
            {
              type: "text",
              text: String(leadName),
            },
            {
              type: "text",
              text: String(serviceName),
            },
          ],
        },
      ],
    });

    const wamId =
      metaResponse?.messages && metaResponse.messages[0]
        ? metaResponse.messages[0].id
        : undefined;

    // Record outbound message in WhatsAppMessage collection
    const createdMsg = await WhatsAppMessage.create({
      leadId: lead._id,
      waId: whatsappService.normalizePhoneNumber(targetPhone),
      direction: "outbound",
      messageType: "template",
      wamId,
      templateName,
      content: {
        text: `Automated Welcome: ${templateName} | Args: [${companyName}, ${leadName}, ${serviceName}]`,
      },
      status: "sent",
    });

    // Append automated follow-up entry in Lead document
    await Lead.findByIdAndUpdate(lead._id, {
      $push: {
        followUps: {
          date: new Date(),
          type: "whatsapp",
          note: `Automated Welcome WhatsApp dispatched (${templateName})`,
        },
      },
      $set: { lastContactedAt: new Date() },
    });

    console.log(`[Auto-Welcome] Successfully dispatched welcome message to ${leadName}.`);
    return createdMsg;
  } catch (error) {
    console.error(
      `[Auto-Welcome Error] Failed to send welcome WhatsApp to Lead ${lead?._id}:`,
      error?.response?.data || error.message
    );
    return null;
  }
};

/**
 * Automated Scheduled Follow-Up Reminder for active leads due for follow-up today.
 */
const processScheduledFollowUps = async () => {
  console.log("[Follow-Up Scheduler] Running daily automated follow-up check...");

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  try {
    // Find leads scheduled for follow-up today (and not already converted/lost/closed)
    const dueLeads = await Lead.find({
      nextFollowUpDate: { $gte: todayStart, $lte: todayEnd },
      status: { $nin: ["converted", "lost", "closed"] },
    });

    console.log(`[Follow-Up Scheduler] Found ${dueLeads.length} leads due for follow-up today.`);

    const results = {
      totalFound: dueLeads.length,
      sentCount: 0,
      skippedCount: 0,
      failedCount: 0,
      details: [],
    };

    const templateName = process.env.META_WA_FOLLOWUP_TEMPLATE;
    if (!templateName) {
      console.log(
        "[Follow-Up Scheduler] Skipped: No Follow-up template configured."
      );
      return {
        totalFound: dueLeads.length,
        sentCount: 0,
        skippedCount: dueLeads.length,
        failedCount: 0,
        message: "No Follow-up template configured.",
        details: [],
      };
    }

    for (const lead of dueLeads) {
      const targetPhone = lead.contact?.whatsapp || lead.contact?.phoneNo;
      if (!targetPhone) {
        results.skippedCount++;
        results.details.push({
          leadId: lead._id,
          name: lead.name,
          status: "skipped",
          reason: "No contact number",
        });
        continue;
      }

      // Check if automated reminder was already sent today to prevent spam
      const alreadySentToday = (lead.followUps || []).some(
        (f) =>
          f.type === "whatsapp" &&
          f.note &&
          f.note.includes("Automated Follow-up WhatsApp reminder") &&
          new Date(f.date) >= todayStart
      );

      if (alreadySentToday) {
        results.skippedCount++;
        results.details.push({
          leadId: lead._id,
          name: lead.name,
          status: "skipped",
          reason: "Already reminded today",
        });
        continue;
      }

      const agentName = lead.contactAgent?.name || "Bhuvi Consultants";
      const leadName = lead.name || "Customer";
      const companyName = lead.companyName || "Bhuvi Consultancy";

      try {
        const metaResponse = await whatsappService.sendTemplateMessage({
          to: targetPhone,
          templateName,
          languageCode: "en",
          components: [
            {
              type: "header",
              parameters: [
                {
                  type: "text",
                  text: String(companyName),
                },
              ],
            },
            {
              type: "body",
              parameters: [
                {
                  type: "text",
                  text: String(leadName),
                },
                {
                  type: "text",
                  text: String(agentName),
                },
              ],
            },
          ],
        });

        const wamId =
          metaResponse?.messages && metaResponse.messages[0]
            ? metaResponse.messages[0].id
            : undefined;

        // Record outbound message in WhatsAppMessage collection
        await WhatsAppMessage.create({
          leadId: lead._id,
          waId: whatsappService.normalizePhoneNumber(targetPhone),
          direction: "outbound",
          messageType: "template",
          wamId,
          templateName,
          content: {
            text: `Automated Follow-up Reminder: ${templateName} | Args: [${leadName}, ${agentName}]`,
          },
          status: "sent",
        });

        // Record interaction in lead's history
        lead.followUps.push({
          date: new Date(),
          type: "whatsapp",
          note: `Automated Follow-up WhatsApp reminder sent (${templateName})`,
        });
        lead.lastContactedAt = new Date();
        await lead.save();

        results.sentCount++;
        results.details.push({
          leadId: lead._id,
          name: lead.name,
          status: "sent",
          phone: targetPhone,
        });
      } catch (sendError) {
        results.failedCount++;
        results.details.push({
          leadId: lead._id,
          name: lead.name,
          status: "failed",
          error: sendError?.response?.data || sendError.message,
        });
      }
    }

    console.log(
      `[Follow-Up Scheduler] Finished: ${results.sentCount} sent, ${results.skippedCount} skipped, ${results.failedCount} failed.`
    );
    return results;
  } catch (error) {
    console.error("[Follow-Up Scheduler Error]", error);
    throw error;
  }
};

module.exports = {
  sendLeadWelcomeWhatsApp,
  processScheduledFollowUps,
};
