const express = require("express");
const WhatsAppRouter = express.Router();
const {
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
} = require("../controller/whatsapp.controller");
const { userAuth } = require("../middlewares/auth.middleware");

// Meta Webhook endpoints (Public - called directly by Meta)
WhatsAppRouter.get("/webhook", verifyWebhook);
WhatsAppRouter.post("/webhook", handleWebhook);

// CRM endpoints (Protected by user authentication)
WhatsAppRouter.get("/analytics", userAuth, getAnalytics);
WhatsAppRouter.get("/templates", userAuth, getAvailableTemplates);
WhatsAppRouter.post("/send", userAuth, sendLeadMessage);
WhatsAppRouter.get("/history/:leadId", userAuth, getLeadWhatsAppHistory);
WhatsAppRouter.post("/cron/trigger-followups", userAuth, triggerScheduledFollowUps);

// Bulk Campaigns
WhatsAppRouter.post("/campaign", userAuth, createBulkCampaign);
WhatsAppRouter.get("/campaign", userAuth, listCampaigns);
WhatsAppRouter.get("/campaign/:id", userAuth, getCampaignById);
WhatsAppRouter.patch("/campaign/:id/cancel", userAuth, cancelCampaign);

module.exports = WhatsAppRouter;
