const { sendSessionTextMessage, sendTemplateMessage } = require("../services/whatsapp.service");

/**
 * Send WhatsApp messages across the system.
 */
const sendMessage = async (data, whatsapp) => {
  if (!whatsapp) {
    console.warn("[sendMessage] Target WhatsApp number is missing.");
    return;
  }

  // 1. Meta WhatsApp Cloud API
  if (process.env.META_WA_ACCESS_TOKEN && process.env.META_WA_PHONE_NUMBER_ID) {
    try {
      if (typeof data === "object" && data.templateName) {
        return await sendTemplateMessage({
          to: whatsapp,
          templateName: data.templateName,
          languageCode: data.languageCode || "en_US",
          parameters: data.parameters || [],
        });
      }

      const textBody = typeof data === "string" ? data : data.text || JSON.stringify(data);
      return await sendSessionTextMessage({
        to: whatsapp,
        text: textBody,
      });
    } catch (error) {
      console.error("[Meta WhatsApp Error]", error?.response?.data || error.message);
      return null;
    }
  }

  // 2. Fallback to Twilio if Twilio credentials exist
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    try {
      const client = require("twilio")(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      );
      const textBody = typeof data === "string" ? data : data.text || JSON.stringify(data);
      const message = await client.messages.create({
        body: textBody,
        from: process.env.TWILIO_PHONE_NUMBER || "whatsapp:+14155238886",
        to: whatsapp.startsWith("whatsapp:") ? whatsapp : `whatsapp:${whatsapp}`,
      });
      return message;
    } catch (error) {
      console.error("[Twilio WhatsApp Error]", error);
      return null;
    }
  }

  console.warn(
    "[sendMessage] Neither Meta WhatsApp Cloud API nor Twilio credentials are configured."
  );
  return null;
};

module.exports = sendMessage;
