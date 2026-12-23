import { useState, useEffect } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FaWhatsapp } from "react-icons/fa";
import { FiRefreshCw } from "react-icons/fi";
import Modal from "../../../components/Modal";

export default function SendWhatsAppModal({ isOpen, onClose, lead, onSuccess }) {
  const [mode, setMode] = useState("template"); // "template" | "direct"
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateName, setSelectedTemplateName] = useState("");
  const [headerParams, setHeaderParams] = useState([]);
  const [params, setParams] = useState([]);
  const [directText, setDirectText] = useState("");
  const [loading, setLoading] = useState(false);

  // Fetch approved templates from Meta via backend
  const fetchTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const res = await axios.get("/api/v1/whatsapp/templates");
      const list = res.data?.templates || [];
      setTemplates(list);
      if (list.length > 0 && !selectedTemplateName) {
        setSelectedTemplateName(list[0].name);
      }
    } catch (err) {
      console.error("Failed to fetch templates:", err);
      toast.error("Could not fetch templates from Meta.");
    } finally {
      setLoadingTemplates(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchTemplates();
    }
  }, [isOpen]);

  const selectedTemplate =
    templates.find((t) => t.name === selectedTemplateName) || templates[0] || null;

  // Re-populate parameter values when template or lead changes
  useEffect(() => {
    if (!selectedTemplate) return;

    const headerCount = selectedTemplate.headerParamCount || 0;
    const initialHeaderParams = Array.from({ length: headerCount }, (_, idx) => {
      return selectedTemplate.headerExamples?.[idx] || "From Bhuvi Consultancy";
    });
    setHeaderParams(initialHeaderParams);

    const count = selectedTemplate.paramCount || 0;
    const initialParams = Array.from({ length: count }, (_, idx) => {
      if (idx === 0) return lead?.name || "Customer";
      if (idx === 1) return lead?.requirement?.service || "Construction Services";
      return selectedTemplate.bodyExamples?.[idx] || "";
    });
    setParams(initialParams);
  }, [selectedTemplateName, templates, lead]);

  const handleHeaderParamChange = (index, value) => {
    setHeaderParams((prev) => {
      const copy = [...prev];
      copy[index] = value;
      return copy;
    });
  };

  const handleParamChange = (index, value) => {
    setParams((prev) => {
      const copy = [...prev];
      copy[index] = value;
      return copy;
    });
  };

  // Generate live preview string
  const renderPreview = () => {
    if (mode === "direct") {
      return directText || "Type your message above...";
    }
    if (!selectedTemplate) {
      return "No template selected.";
    }

    let headerPreview = selectedTemplate.headerText || "";
    headerParams.forEach((val, idx) => {
      headerPreview = headerPreview.replace(`{{${idx + 1}}}`, val || `[Header ${idx + 1}]`);
    });

    let bodyPreview = selectedTemplate.sampleText || selectedTemplate.body || selectedTemplate.name;
    params.forEach((val, idx) => {
      bodyPreview = bodyPreview.replace(`{{${idx + 1}}}`, val || `[Value ${idx + 1}]`);
    });

    return headerPreview ? `${headerPreview}\n\n${bodyPreview}` : bodyPreview;
  };

  const handleSend = async () => {
    const targetPhone = lead?.contact?.whatsapp || lead?.contact?.phoneNo;
    if (!targetPhone) {
      toast.error("Lead does not have a contact or WhatsApp number.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        leadId: lead._id,
        messageType: mode === "template" ? "template" : "text",
        ...(mode === "template"
          ? {
              templateName: selectedTemplate?.name,
              languageCode: selectedTemplate?.language || "en",
              headerParameters: headerParams,
              parameters: params,
            }
          : {
              text: directText,
            }),
      };

      const res = await axios.post("/api/v1/whatsapp/send", payload);
      toast.success(res.data?.message || "WhatsApp message sent successfully!");
      if (onSuccess) onSuccess(res.data?.data);
      onClose();
    } catch (err) {
      const errorMsg =
        err?.response?.data?.error ||
        err?.response?.data?.details?.message ||
        err?.message ||
        "Failed to send WhatsApp message.";
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const recipientNumber = lead?.contact?.whatsapp || lead?.contact?.phoneNo || "No number";

  return (
    <Modal isOpen={isOpen} onClose={onClose} head="Send WhatsApp Message">
      <div className="space-y-4 text-sm">
        {/* RECIPIENT INFO */}
        <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-center gap-2 text-green-900">
            <FaWhatsapp className="text-xl text-green-600" />
            <div>
              <p className="font-semibold text-xs text-gray-500 uppercase tracking-wide">
                Recipient
              </p>
              <p className="font-medium text-gray-800">
                {lead?.name} ({recipientNumber})
              </p>
            </div>
          </div>
        </div>

        {/* MODE SELECTOR */}
        <div className="flex rounded-lg border bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => setMode("template")}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${
              mode === "template"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Approved Meta Template
          </button>
          <button
            type="button"
            onClick={() => setMode("direct")}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${
              mode === "direct"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Direct Message (24h Window)
          </button>
        </div>

        {/* TEMPLATE PICKER */}
        {mode === "template" ? (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-gray-700">
                  Select Verified Template from Meta
                </label>
                <button
                  type="button"
                  onClick={fetchTemplates}
                  disabled={loadingTemplates}
                  className="text-xs text-green-700 hover:text-green-800 inline-flex items-center gap-1"
                  title="Sync latest templates from Meta Account"
                >
                  <FiRefreshCw className={`text-[10px] ${loadingTemplates ? "animate-spin" : ""}`} />
                  Sync Meta
                </button>
              </div>

              {loadingTemplates ? (
                <div className="p-2 border rounded-lg text-xs text-gray-500 bg-gray-50">
                  Loading templates from Meta...
                </div>
              ) : templates.length === 0 ? (
                <div className="p-3 border rounded-lg text-xs text-amber-700 bg-amber-50">
                  No approved templates found in Meta. Please check your WhatsApp Manager.
                </div>
              ) : (
                <select
                  value={selectedTemplateName}
                  onChange={(e) => setSelectedTemplateName(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm bg-white focus:ring-2 focus:ring-green-500 font-mono"
                >
                  {templates.map((tmpl) => (
                    <option key={tmpl.name} value={tmpl.name}>
                      {tmpl.name} ({tmpl.category || "UTILITY"} • {tmpl.language || "en"})
                    </option>
                  ))}
                </select>
              )}

              {selectedTemplate && (
                <p className="text-xs text-gray-500 mt-1 italic">
                  Meta Template: <span className="font-medium text-gray-700">{selectedTemplate.name}</span>{" "}
                  ({(selectedTemplate.headerParamCount || 0) + (selectedTemplate.paramCount || 0)} variables)
                </p>
              )}
            </div>

            {/* HEADER PARAMETER INPUTS */}
            {selectedTemplate && selectedTemplate.headerParamCount > 0 && (
              <div className="space-y-2 border-t pt-3">
                <label className="block text-xs font-semibold text-gray-700">
                  Header Variables
                </label>
                {headerParams.map((paramVal, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs font-mono bg-blue-100 px-2 py-1 rounded text-blue-800">
                      {`H{{${idx + 1}}}`}
                    </span>
                    <input
                      type="text"
                      value={paramVal}
                      onChange={(e) => handleHeaderParamChange(idx, e.target.value)}
                      placeholder={`Header value for {{${idx + 1}}}`}
                      className="flex-1 border rounded-md p-1.5 text-sm focus:ring-1 focus:ring-green-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* TEMPLATE PARAMETER INPUTS */}
            {selectedTemplate && selectedTemplate.paramCount > 0 && (
              <div className="space-y-2 border-t pt-3">
                <label className="block text-xs font-semibold text-gray-700">
                  Body Variables
                </label>
                {params.map((paramVal, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs font-mono bg-gray-200 px-2 py-1 rounded text-gray-700">
                      {`{{${idx + 1}}}`}
                    </span>
                    <input
                      type="text"
                      value={paramVal}
                      onChange={(e) => handleParamChange(idx, e.target.value)}
                      placeholder={`Value for {{${idx + 1}}}`}
                      className="flex-1 border rounded-md p-1.5 text-sm focus:ring-1 focus:ring-green-500"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="mb-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs text-yellow-800">
              Note: Direct custom messages can only be sent if the customer messaged your
              WhatsApp number in the last 24 hours.
            </div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Custom Message
            </label>
            <textarea
              rows={4}
              value={directText}
              onChange={(e) => setDirectText(e.target.value)}
              placeholder="Type message here..."
              className="w-full border rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-500"
            />
          </div>
        )}

        {/* LIVE MESSAGE PREVIEW */}
        <div className="border rounded-lg bg-gray-50 p-3">
          <p className="text-xs font-semibold text-gray-500 mb-1">WhatsApp Live Preview</p>
          <div className="bg-[#DCF8C6] border border-green-300 rounded-lg p-3 text-xs text-gray-900 leading-relaxed shadow-sm whitespace-pre-wrap">
            {renderPreview()}
          </div>
        </div>

        {/* ACTIONS */}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 border rounded-lg text-gray-700 hover:bg-gray-100 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={loading || (mode === "template" && !selectedTemplate)}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg shadow transition flex items-center gap-2 disabled:opacity-50"
          >
            <FaWhatsapp className="text-lg" />
            {loading ? "Sending..." : "Send Message"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
