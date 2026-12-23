const cron = require("node-cron");
const { processScheduledFollowUps } = require("../services/whatsappAutomation.service");
const { processScheduledCampaigns } = require("../services/whatsappCampaign.service");

/**
 * Initializes CRM background schedulers
 */
const initScheduler = () => {
  console.log("[Scheduler] Initializing automated background jobs...");

  // Daily Automated WhatsApp Follow-up check: Every day at 10:00 AM
  cron.schedule("00 10 * * *", async () => {
    console.log("[Scheduler] 10:00 AM Cron triggered: Processing daily follow-ups...");
    try {
      await processScheduledFollowUps();
    } catch (error) {
      console.error("[Scheduler Error] Daily follow-up failed:", error.message);
    }
  });

  // Scheduled Bulk Campaigns check: Every day at 6 AM
  cron.schedule("00 06 * * *", async () => {
    try {
      await processScheduledCampaigns();
    } catch (error) {
      console.error("[Scheduler Error] Scheduled campaign check failed:", error.message);
    }
  });

  console.log("[Scheduler] Daily follow-up cron scheduled for 10:00 AM (0 10 * * *).");
  console.log("[Scheduler] Scheduled campaign cron active (every day at 6 AM).");
};

module.exports = {
  initScheduler,
  triggerFollowUpsNow: processScheduledFollowUps,
  triggerScheduledCampaignsNow: processScheduledCampaigns,
};
