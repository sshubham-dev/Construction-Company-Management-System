const mongoose = require("mongoose");

const whatsappMessageSchema = new mongoose.Schema(
  {
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      index: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      index: true,
    },
    waId: {
      type: String, // Recipient/Sender WhatsApp phone number with country code (e.g. 919876543210)
      required: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ["inbound", "outbound"],
      required: true,
      index: true,
    },
    messageType: {
      type: String,
      enum: ["template", "text", "document", "image", "interactive"],
      default: "text",
    },
    wamId: {
      type: String, // Meta WhatsApp Message ID (wamid.HBgL...)
      unique: true,
      sparse: true,
      index: true,
    },
    templateName: {
      type: String,
    },
    content: {
      text: { type: String },
      mediaUrl: { type: String },
      caption: { type: String },
      fileName: { type: String },
    },
    status: {
      type: String,
      enum: ["queued", "sent", "delivered", "read", "failed"],
      default: "queued",
      index: true,
    },
    error: {
      code: Number,
      message: String,
      error_data: mongoose.Schema.Types.Mixed,
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

const WhatsAppMessage = mongoose.model("WhatsAppMessage", whatsappMessageSchema);

module.exports = WhatsAppMessage;
