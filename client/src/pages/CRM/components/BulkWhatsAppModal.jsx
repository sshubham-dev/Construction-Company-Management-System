import { useState, useEffect } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FaWhatsapp, FaUsers } from "react-icons/fa";
import { FiRefreshCw, FiCalendar } from "react-icons/fi";
import Modal from "../../../components/Modal";

export default function BulkWhatsAppModal({
  isOpen,
  onClose,
  selectedLeads = [],
  onSuccess,
}) {
  const [title, setTitle] = useState("");
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateName, setSelectedTemplateName] = useState("");
  const [headerParams, setHeaderParams] = useState([]);
  const [params, setParams] = useState([]);
  const [sendMode, setSendMode] = useState("now"); // "now" | "schedule"
  const [scheduledAt, setScheduledAt] = useState("");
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
      console.error("Failed to load templates:", err);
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

  // Initialize parameters when template selection changes
  useEffect(() => {
    if (!selectedTemplate) return;

    const headerCount = selectedTemplate.headerParamCount || 0;
    const initialHeaderParams = Array.from({ length: headerCount }, (_, idx) => {
      return selectedTemplate.headerExamples?.[idx] || "From Bhuvi Consultancy";
    });
    setHeaderParams(initialHeaderParams);

    const count = selectedTemplate.paramCount || 0;
    const initialParams = Array.from({ length: count }, (_, idx) => {
      if (idx === 0) return "{name}";
      if (idx === 1) return "{service}";
      return selectedTemplate.bodyExamples?.[idx] || "";
    });
    setParams(initialParams);
  }, [selectedTemplateName, templates]);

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

  const renderPreview = () => {
    if (!selectedTemplate) return "No template selected.";
    const sampleLead = selectedLeads[0] || {
      name: "John Doe",
      requirement: { service: "Residential Construction" },
    };

    const resolveTokens = (val) => {
      let resolved = String(val);
      resolved = resolved.replace(/{name}/gi, sampleLead.name || "Customer");
      resolved = resolved.replace(
        /{service}/gi,
        sampleLead.requirement?.service || "Construction Services"
      );
      resolved = resolved.replace(/{agent}/gi, "Bhuvi Consultants");
      return resolved;
    };

    let headerPreview = selectedTemplate.headerText || "";
    headerParams.forEach((param, idx) => {
      headerPreview = headerPreview.replace(`{{${idx + 1}}}`, resolveTokens(param));
    });

    let bodyPreview = selectedTemplate.sampleText || selectedTemplate.name;
    params.forEach((param, idx) => {
      bodyPreview = bodyPreview.replace(`{{${idx + 1}}}`, resolveTokens(param));
    });

    return headerPreview ? `${headerPreview}\n\n${bodyPreview}` : bodyPreview;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Please enter a campaign name.");
      return;
    }

    if (selectedLeads.length === 0) {
      toast.error("No leads selected.");
      return;
    }

    if (!selectedTemplate) {
      toast.error("Please select an approved Meta template.");
      return;
    }

    if (sendMode === "schedule") {
      if (!scheduledAt) {
        toast.error("Please select a date to schedule the campaign.");
        return;
      }
      const [y, m, d] = scheduledAt.split("-").map(Number);
      const targetAt6AM = new Date(y, m - 1, d, 6, 0, 0, 0);
      if (targetAt6AM <= new Date()) {
        toast.error("Please select a future date (after today's 6:00 AM run).");
        return;
      }
    }

    setLoading(true);
    try {
      const leadIds = selectedLeads.map((l) => l._id);
      const payload = {
        title: title.trim(),
        templateName: selectedTemplate.name,
        languageCode: selectedTemplate.language || "en",
        headerParameters: headerParams,
        parameters: params,
        leadIds,
        ...(sendMode === "schedule" ? { scheduledAt } : {}),
      };

      const res = await axios.post("/api/v1/whatsapp/campaign", payload);
      toast.success(
        sendMode === "schedule"
          ? `Campaign '${title}' scheduled for ${new Date(scheduledAt + "T06:00:00").toLocaleDateString()}!`
          : `Campaign '${title}' started for ${selectedLeads.length} leads!`
      );
      if (onSuccess) onSuccess(res.data?.campaign);
      onClose();
    } catch (err) {
      const errorMsg =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to start bulk campaign.";
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      head="Launch Bulk WhatsApp Campaign"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {/* RECIPIENTS SUMMARY BADGE */}
        <div className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold">
              <FaUsers className="text-sm" />
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Target Audience
              </p>
              <p className="font-semibold text-emerald-950">
                {selectedLeads.length} Leads Selected
              </p>
            </div>
          </div>
        </div>

        {/* CAMPAIGN TITLE */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Campaign Name *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Festival Follow-Up / Warm Leads Outreach"
            className="w-full border rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* TEMPLATE PICKER */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-gray-700">
              Select Verified Template from Meta *
            </label>
            <button
              type="button"
              onClick={fetchTemplates}
              disabled={loadingTemplates}
              className="text-xs text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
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
              No approved templates found on Meta. Please check your WhatsApp Manager.
            </div>
          ) : (
            <select
              value={selectedTemplateName}
              onChange={(e) => setSelectedTemplateName(e.target.value)}
              className="w-full border rounded-lg p-2 text-sm bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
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

        {/* HEADER PARAMETERS */}
        {selectedTemplate && selectedTemplate.headerParamCount > 0 && (
          <div className="space-y-2 border-t pt-3">
            <label className="block text-xs font-semibold text-gray-700">
              Header Dynamic Variables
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
                  placeholder={`Header Parameter {{${idx + 1}}}`}
                  className="flex-1 border rounded-md p-1.5 text-sm focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            ))}
          </div>
        )}

        {/* TEMPLATE PARAMETERS */}
        {selectedTemplate && selectedTemplate.paramCount > 0 && (
          <div className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-gray-700">
                Body Dynamic Variables
              </label>
              <span className="text-[11px] text-gray-500">
                Tip: Use <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">&#123;name&#125;</code> or <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">&#123;service&#125;</code>
              </span>
            </div>

            {params.map((paramVal, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-xs font-mono bg-gray-200 px-2 py-1 rounded text-gray-700">
                  {`{{${idx + 1}}}`}
                </span>
                <input
                  type="text"
                  value={paramVal}
                  onChange={(e) => handleParamChange(idx, e.target.value)}
                  placeholder={`Parameter {{${idx + 1}}}`}
                  className="flex-1 border rounded-md p-1.5 text-sm focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            ))}
          </div>
        )}

        {/* LIVE MESSAGE PREVIEW */}
        <div className="border rounded-lg bg-gray-50 p-3">
          <p className="text-xs font-semibold text-gray-500 mb-1">
            WhatsApp Live Preview (Personalized for sample lead:{" "}
            <span className="text-gray-800">
              {selectedLeads[0]?.name || "Customer"}
            </span>
            )
          </p>
          <div className="bg-[#DCF8C6] border border-green-300 rounded-lg p-3 text-xs text-gray-900 leading-relaxed shadow-sm whitespace-pre-wrap">
            {renderPreview()}
          </div>
        </div>

        {/* DELIVERY SCHEDULE */}
        <div className="border-t pt-3 space-y-2.5">
          <label className="block text-xs font-semibold text-gray-700">
            Delivery Timing
          </label>
          <div className="flex rounded-lg border bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setSendMode("now")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${
                sendMode === "now"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              Send Immediately
            </button>
            <button
              type="button"
              onClick={() => setSendMode("schedule")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition inline-flex items-center justify-center gap-1.5 ${
                sendMode === "schedule"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FiCalendar className="text-xs" />
              Schedule for Festival / Date
            </button>
          </div>

          {sendMode === "schedule" && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg space-y-1.5">
              <label className="block text-xs font-medium text-indigo-900">
                Select Date to Auto-Send *
              </label>
              <input
                type="date"
                required
                value={scheduledAt}
                min={(() => {
                  const now = new Date();
                  // If past 6:00 AM today, earliest schedulable date is tomorrow
                  if (now.getHours() >= 6) {
                    now.setDate(now.getDate() + 1);
                  }
                  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 10);
                })()}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full border border-indigo-300 rounded-md p-2 text-sm bg-white focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[11px] text-indigo-700">
                Messages will be automatically dispatched at 6:00 AM on the selected date to all {selectedLeads.length} leads.
              </p>
            </div>
          )}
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
            type="submit"
            disabled={loading || selectedLeads.length === 0 || !selectedTemplate}
            className={`px-4 py-2 text-white font-medium rounded-lg shadow transition flex items-center gap-2 disabled:opacity-50 ${
              sendMode === "schedule"
                ? "bg-indigo-600 hover:bg-indigo-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {sendMode === "schedule" ? (
              <FiCalendar className="text-base" />
            ) : (
              <FaWhatsapp className="text-lg" />
            )}
            {loading
              ? sendMode === "schedule"
                ? "Scheduling..."
                : "Starting Queue..."
              : sendMode === "schedule"
              ? `Schedule for ${selectedLeads.length} Leads`
              : `Launch to ${selectedLeads.length} Leads`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
