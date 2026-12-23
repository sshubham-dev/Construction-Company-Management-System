const mongoose = require("mongoose");

const whatsappCampaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    templateName: {
      type: String,
      required: true,
    },
    languageCode: {
      type: String,
      default: "en",
    },
    headerParameters: [
      {
        type: String,
      },
    ],
    parameters: [
      {
        type: String,
      },
    ],
    status: {
      type: String,
      enum: ["draft", "scheduled", "processing", "completed", "failed", "cancelled"],
      default: "processing",
      index: true,
    },
    scheduledAt: {
      type: Date,
      index: true,
    },
    totalRecipients: {
      type: Number,
      default: 0,
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    recipients: [
      {
        leadId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Lead",
        },
        waId: String,
        name: String,
        wamId: String,
        status: {
          type: String,
          enum: ["pending", "sent", "delivered", "read", "failed"],
          default: "pending",
        },
        error: String,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    completedAt: Date,
  },
  { timestamps: true }
);

const WhatsAppCampaign = mongoose.model(
  "WhatsAppCampaign",
  whatsappCampaignSchema
);

module.exports = WhatsAppCampaign;
