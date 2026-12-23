const axios = require("axios");

/**
 * Normalizes phone numbers to standard 10-digit Indian numbers with country code 91.
 */
const normalizePhoneNumber = (phone) => {
  if (!phone) return "";
  let cleaned = String(phone).replace(/\D/g, "");
  if (cleaned.length === 10) {
    cleaned = "91" + cleaned;
  }
  return cleaned;
};

/**
 * Helper to build the Meta Graph API URL and Axios client
 */
const getWhatsAppClient = () => {
  const token = process.env.META_WA_ACCESS_TOKEN;
  const phoneNumberId = process.env.META_WA_PHONE_NUMBER_ID;
  const version = process.env.META_WA_API_VERSION || "v21.0";

  if (!token || !phoneNumberId) {
    throw new Error(
      "Meta WhatsApp credentials (META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID) are not configured."
    );
  }

  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  const client = axios.create({
    baseURL: url,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    timeout: 15000,
  });

  return { client, url };
};

/**
 * Send pre-approved template message
 * @param {Object} options
 * @param {string} options.to - Recipient phone number
 * @param {string} options.templateName - Approved template name in Meta Manager
 * @param {string} [options.languageCode='en_US'] - Template language code (e.g. 'en_US', 'hi_IN')
 * @param {Array} [options.parameters=[]] - Array of string values for {{1}}, {{2}} in template body
 * @param {Array} [options.headerParameters=[]] - Array of string values for {{1}} in template header
 * @param {Array} [options.components] - Optional custom components override
 */
const sendTemplateMessage = async ({
  to,
  templateName,
  languageCode = "en_US",
  parameters = [],
  headerParameters = [],
  components,
}) => {
  const recipient = normalizePhoneNumber(to);
  if (!recipient) {
    throw new Error("Recipient phone number is invalid or empty.");
  }

  const { client } = getWhatsAppClient();

  // If explicit components not supplied, format header and body parameters
  let formattedComponents = components;
  if (!formattedComponents) {
    formattedComponents = [];
    if (Array.isArray(headerParameters) && headerParameters.length > 0) {
      formattedComponents.push({
        type: "header",
        parameters: headerParameters.map((val) => ({
          type: "text",
          text: String(val),
        })),
      });
    }
    if (Array.isArray(parameters) && parameters.length > 0) {
      formattedComponents.push({
        type: "body",
        parameters: parameters.map((val) => ({
          type: "text",
          text: String(val),
        })),
      });
    }
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipient,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      ...(formattedComponents && formattedComponents.length > 0
        ? { components: formattedComponents }
        : {}),
    },
  };

  const response = await client.post("", payload);
  return response.data;
};

/**
 * Send standard text message (Customer service 24-hour window)
 * @param {Object} options
 * @param {string} options.to - Recipient phone number
 * @param {string} options.text - Message content
 */
const sendSessionTextMessage = async ({ to, text }) => {
  const recipient = normalizePhoneNumber(to);
  if (!recipient) {
    throw new Error("Recipient phone number is invalid or empty.");
  }
  if (!text || !text.trim()) {
    throw new Error("Message text cannot be empty.");
  }

  const { client } = getWhatsAppClient();

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipient,
    type: "text",
    text: {
      preview_url: false,
      body: text.trim(),
    },
  };

  const response = await client.post("", payload);
  return response.data;
};

/**
 * Send document (e.g. PDF Quotations, Invoices, Brochures)
 * @param {Object} options
 * @param {string} options.to - Recipient phone number
 * @param {string} options.documentUrl - Public HTTPS URL of the file
 * @param {string} options.filename - Display name of the file
 * @param {string} [options.caption] - Optional document caption
 */
const sendDocumentMessage = async ({ to, documentUrl, filename, caption = "" }) => {
  const recipient = normalizePhoneNumber(to);
  if (!recipient) {
    throw new Error("Recipient phone number is invalid or empty.");
  }
  if (!documentUrl) {
    throw new Error("Document URL is required.");
  }

  const { client } = getWhatsAppClient();

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipient,
    type: "document",
    document: {
      link: documentUrl,
      filename: filename || "Document.pdf",
      caption: caption || undefined,
    },
  };

  const response = await client.post("", payload);
  return response.data;
};

module.exports = {
  normalizePhoneNumber,
  sendTemplateMessage,
  sendSessionTextMessage,
  sendDocumentMessage,
};
