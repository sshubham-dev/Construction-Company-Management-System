import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  FaWhatsapp,
  FaCheckDouble,
  FaComments,
  FaPaperPlane,
  FaBullhorn,
  FaEye,
} from "react-icons/fa";
import { FiRefreshCw, FiArrowLeft, FiCalendar, FiXCircle } from "react-icons/fi";
import CampaignDetailModal from "./components/CampaignDetailModal";

export default function WhatsAppAnalytics() {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/v1/whatsapp/analytics");
      setAnalytics(res.data?.analytics || null);
    } catch (err) {
      console.error("Failed to load WhatsApp analytics:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelScheduled = async (campaignId, title) => {
    try {
      await axios.patch(`/api/v1/whatsapp/campaign/${campaignId}/cancel`);
      toast.success(`Scheduled campaign '${title}' cancelled.`);
      fetchAnalytics();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to cancel campaign.");
    }
  };

  const overview = analytics?.overview || {
    totalOutbound: 0,
    totalInbound: 0,
    totalDelivered: 0,
    totalRead: 0,
    totalFailed: 0,
    totalCampaigns: 0,
    deliveryRate: 0,
    readRate: 0,
    replyRate: 0,
  };

  const campaigns = analytics?.campaigns || [];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6 pb-16">
      {/* PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-4">
        <div className="flex items-start sm:items-center gap-3">
          {/* <button
            onClick={() => navigate("/crm/leads")}
            className="p-2 border rounded-lg hover:bg-gray-100 text-gray-600 transition"
            title="Back to Leads"
          >
            <FiArrowLeft className="text-base" />
          </button> */}
          <div>
            <div className="flex items-center gap-2">
              <FaWhatsapp className="text-emerald-600 text-xl" />
              <h1 className="text-xl md:text-2xl font-bold text-gray-900">
                WhatsApp Campaigns &amp; Analytics
              </h1>
            </div>
            <p className="text-xs md:text-sm text-gray-500 mt-0.5">
              Real-time delivery receipts, open rates, and customer reply analytics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchAnalytics}
            disabled={loading}
            className="px-3 py-2 border rounded-lg hover:bg-gray-100 text-gray-700 text-xs font-medium transition inline-flex items-center gap-1.5"
          >
            <FiRefreshCw className={`text-sm ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => navigate("/crm/leads")}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition inline-flex items-center gap-1.5"
          >
            <FaBullhorn className="text-xs" />
            New Campaign
          </button>
        </div>
      </div>

      {/* 4 CORE KPI METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL OUTBOUND */}
        <div className="p-4 bg-white rounded-xl border shadow-sm">
          <div className="flex items-center justify-between text-gray-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Total Messages
            </span>
            <FaPaperPlane className="text-gray-400 text-sm" />
          </div>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {overview.totalOutbound}
          </p>
          <p className="text-xs text-gray-500 mt-2">
            Campaigns &amp; Auto-triggers ({overview.totalFailed} failed)
          </p>
        </div>

        {/* DELIVERY RATE */}
        <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between text-emerald-800 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Delivery Rate
            </span>
            <FaCheckDouble className="text-emerald-600 text-sm" />
          </div>
          <p className="text-3xl font-bold text-emerald-950 mt-1">
            {overview.deliveryRate}%
          </p>
          <div className="w-full bg-emerald-200 h-2 rounded-full mt-2.5 overflow-hidden">
            <div
              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(overview.deliveryRate, 100)}%` }}
            />
          </div>
          <p className="text-xs text-emerald-700 mt-1.5">
            {overview.totalDelivered} delivered successfully
          </p>
        </div>

        {/* READ / OPEN RATE */}
        <div className="p-4 bg-sky-50/70 rounded-xl border border-sky-200 shadow-sm">
          <div className="flex items-center justify-between text-sky-800 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Read Rate (Opens)
            </span>
            <FaCheckDouble className="text-sky-600 text-sm" />
          </div>
          <p className="text-3xl font-bold text-sky-950 mt-1">
            {overview.readRate}%
          </p>
          <div className="w-full bg-sky-200 h-2 rounded-full mt-2.5 overflow-hidden">
            <div
              className="bg-sky-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(overview.readRate, 100)}%` }}
            />
          </div>
          <p className="text-xs text-sky-700 mt-1.5">
            {overview.totalRead} customers opened (Blue tick)
          </p>
        </div>

        {/* REPLY / ENGAGEMENT RATE */}
        <div className="p-4 bg-purple-50/70 rounded-xl border border-purple-200 shadow-sm">
          <div className="flex items-center justify-between text-purple-800 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Reply Rate
            </span>
            <FaComments className="text-purple-600 text-sm" />
          </div>
          <p className="text-3xl font-bold text-purple-950 mt-1">
            {overview.replyRate}%
          </p>
          <div className="w-full bg-purple-200 h-2 rounded-full mt-2.5 overflow-hidden">
            <div
              className="bg-purple-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(overview.replyRate, 100)}%` }}
            />
          </div>
          <p className="text-xs text-purple-700 mt-1.5">
            {overview.totalInbound} replies received
          </p>
        </div>
      </div>

      {/* CAMPAIGNS PERFORMANCE TABLE */}
      <div className="border rounded-xl bg-white shadow-sm overflow-hidden">
        <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FaBullhorn className="text-emerald-600" />
            <h2 className="font-semibold text-gray-800 text-sm uppercase tracking-wide">
              Campaign Performance History
            </h2>
          </div>
          <span className="text-xs text-gray-500 font-medium">
            {campaigns.length} Campaign{campaigns.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-100 text-gray-600 font-semibold text-xs uppercase">
              <tr>
                <th className="p-3.5">SR. No.</th>
                <th className="p-1">Campaign Name</th>
                <th className="p-3.5">Meta Template</th>
                <th className="p-3.5">Target Leads</th>
                <th className="p-3.5">Delivered</th>
                <th className="p-3.5">Read (Open)</th>
                <th className="p-3.5">Failed</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y text-gray-700 text-xs md:text-sm">
              {loading && campaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-500">
                    Loading campaign performance...
                  </td>
                </tr>
              ) : campaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-gray-400">
                    <FaWhatsapp className="text-4xl mx-auto mb-2 text-gray-300" />
                    <p className="font-medium text-gray-600">
                      No broadcast campaigns launched yet.
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Select leads from the Leads page and click &quot;Launch Bulk WhatsApp&quot; to start.
                    </p>
                  </td>
                </tr>
              ) : (
                campaigns.map((c, index) => (
                  <tr key={c._id} className="hover:bg-gray-50 transition">
                    <td className="p-3.5 font-mono text-xs text-gray-600">
                      {index + 1}.
                    </td>
                    <td className="p-1 font-medium text-gray-900">
                      {c.title}
                      <span className="block text-xs text-gray-400 font-normal mt-0.5">
                        {new Date(c.createdAt).toLocaleDateString()} by {c.createdBy}
                      </span>
                      {c.scheduledAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded mt-1">
                          <FiCalendar className="text-[10px]" />
                          {c.status === "scheduled" ? "Scheduled for: " : "Scheduled: "}
                          {new Date(c.scheduledAt).toLocaleDateString()}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 font-mono text-xs text-gray-600">
                      {c.templateName}
                    </td>
                    <td className="p-3.5 font-semibold text-gray-800">
                      {c.totalRecipients}
                    </td>
                    <td className="p-3.5">
                      <span className="text-emerald-700 font-semibold">
                        {c.deliveredCount}
                      </span>{" "}
                      <span className="text-gray-400 text-xs">
                        ({c.deliveryRate}%)
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="text-sky-700 font-semibold">
                        {c.readCount}
                      </span>{" "}
                      <span className="text-gray-400 text-xs">
                        ({c.readRate}%)
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`font-semibold ${
                          c.failedCount > 0 ? "text-red-600" : "text-gray-400"
                        }`}
                      >
                        {c.failedCount}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold capitalize ${
                          c.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : c.status === "scheduled"
                            ? "bg-indigo-100 text-indigo-800"
                            : c.status === "processing"
                            ? "bg-amber-100 text-amber-800 animate-pulse"
                            : c.status === "cancelled"
                            ? "bg-gray-200 text-gray-700"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                      {c.status === "scheduled" && (
                        <button
                          onClick={() => handleCancelScheduled(c._id, c.title)}
                          className="px-2.5 py-1.5 text-red-700 bg-red-50 hover:bg-red-100 rounded-lg font-medium text-xs transition inline-flex items-center gap-1"
                          title="Cancel scheduled campaign"
                        >
                          <FiXCircle className="text-xs" /> Cancel
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setSelectedCampaignId(c._id);
                          setIsDetailOpen(true);
                        }}
                        className="px-3 py-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg font-medium text-xs transition inline-flex items-center gap-1.5"
                      >
                        <FaEye className="text-xs" /> Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DRILL-DOWN MODAL */}
      <CampaignDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        campaignId={selectedCampaignId}
      />
    </div>
  );
}
