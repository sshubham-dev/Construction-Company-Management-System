import { useState, useEffect } from "react";
import axios from "axios";
import { FaCheck, FaCheckDouble, FaTimesCircle, FaWhatsapp } from "react-icons/fa";
import { FiRefreshCw, FiSearch } from "react-icons/fi";
import Modal from "../../../components/Modal";

export default function CampaignDetailModal({ isOpen, onClose, campaignId }) {
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (campaignId && isOpen) {
      fetchDetail();
    }
  }, [campaignId, isOpen]);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/v1/whatsapp/campaign/${campaignId}`);
      setCampaign(res.data?.campaign || null);
    } catch (err) {
      console.error("Failed to load campaign details:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const recipients = campaign?.recipients || [];
  const filteredRecipients = recipients.filter((r) => {
    const nameMatch = (r.name || "").toLowerCase().includes(search.toLowerCase());
    const phoneMatch = (r.waId || "").includes(search);
    const statusMatch = statusFilter === "all" || r.status === statusFilter;
    return (nameMatch || phoneMatch) && statusMatch;
  });

  const deliveredCount = recipients.filter((r) =>
    ["delivered", "read"].includes(r.status)
  ).length;
  const readCount = recipients.filter((r) => r.status === "read").length;
  const failedCount = recipients.filter((r) => r.status === "failed").length;

  const renderStatusBadge = (status) => {
    switch (status) {
      case "read":
        return (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-medium">
            <FaCheckDouble className="text-sky-600 text-xs" /> Read
          </span>
        );
      case "delivered":
        return (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
            <FaCheckDouble className="text-emerald-600 text-xs" /> Delivered
          </span>
        );
      case "sent":
        return (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium">
            <FaCheck className="text-gray-500 text-xs" /> Sent
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
            <FaTimesCircle className="text-red-500 text-xs" /> Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
            Pending
          </span>
        );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      head={campaign?.title || "Campaign Details"}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4 text-sm max-h-[80vh] flex flex-col">
        {/* TOP STATS CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div className="p-3 bg-gray-50 rounded-lg border text-center">
            <p className="text-xs text-gray-500">Total Leads</p>
            <p className="text-lg font-bold text-gray-800">{recipients.length}</p>
          </div>
          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-center">
            <p className="text-xs text-emerald-700">Delivered</p>
            <p className="text-lg font-bold text-emerald-800">{deliveredCount}</p>
          </div>
          <div className="p-3 bg-sky-50 rounded-lg border border-sky-200 text-center">
            <p className="text-xs text-sky-700">Read (Open)</p>
            <p className="text-lg font-bold text-sky-800">{readCount}</p>
          </div>
          <div className="p-3 bg-red-50 rounded-lg border border-red-200 text-center">
            <p className="text-xs text-red-700">Failed / Bounce</p>
            <p className="text-lg font-bold text-red-800">{failedCount}</p>
          </div>
        </div>

        {/* CAMPAIGN INFO */}
        <div className="p-2.5 bg-gray-50 rounded-lg text-xs text-gray-600 flex flex-wrap gap-x-6 gap-y-1">
          <span>
            <strong className="text-gray-800">Template:</strong> {campaign?.templateName}
          </span>
          <span>
            <strong className="text-gray-800">Created:</strong>{" "}
            {campaign?.createdAt ? new Date(campaign.createdAt).toLocaleString() : "-"}
          </span>
          {campaign?.scheduledAt && (
            <span>
              <strong className="text-indigo-800">Scheduled For:</strong>{" "}
              <span className="text-indigo-700 font-medium">
                {new Date(campaign.scheduledAt).toLocaleDateString()}
              </span>
            </span>
          )}
          <span>
            <strong className="text-gray-800">Status:</strong>{" "}
            <span className="capitalize font-medium text-emerald-700">
              {campaign?.status}
            </span>
          </span>
        </div>

        {/* SEARCH & FILTER BAR */}
        <div className="flex gap-2 items-center">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search recipient name or phone..."
              className="w-full pl-9 pr-3 py-1.5 border rounded-lg text-xs focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border rounded-lg px-2 py-1.5 text-xs bg-white text-gray-700"
          >
            <option value="all">All Statuses</option>
            <option value="read">Read</option>
            <option value="delivered">Delivered</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
          </select>

          <button
            onClick={fetchDetail}
            disabled={loading}
            className="p-2 border rounded-lg hover:bg-gray-100 text-gray-600 transition"
            title="Refresh statuses"
          >
            <FiRefreshCw className={`text-xs ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* RECIPIENT TABLE */}
        <div className="flex-1 overflow-y-auto border rounded-lg max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-100 border-b sticky top-0 text-gray-600 font-semibold">
              <tr>
                <th className="p-2.5">SR. No.</th>
                <th className="p-1">Lead Name</th>
                <th className="p-2.5">WhatsApp Number</th>
                <th className="p-2.5">Delivery Status</th>
                <th className="p-2.5">Details / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && recipients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-gray-500">
                    Loading recipients...
                  </td>
                </tr>
              ) : filteredRecipients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-gray-400">
                    No matching recipients found.
                  </td>
                </tr>
              ) : (
                filteredRecipients.map((r, idx) => (
                  <tr key={r._id || idx} className="hover:bg-gray-50">
                    <td className="p-2.5 font-medium text-gray-800">{idx + 1}.</td>
                    <td className="p-1 font-medium text-gray-800">{r.name || "Customer"}</td>
                    <td className="p-2.5 text-gray-600">{r.waId || "-"}</td>
                    <td className="p-2.5">{renderStatusBadge(r.status)}</td>
                    <td className="p-2.5 text-gray-500">
                      {r.error ? (
                        <span className="text-red-500 text-[11px]" title={r.error}>
                          {r.error.length > 35 ? r.error.slice(0, 35) + "..." : r.error}
                        </span>
                      ) : r.wamId ? (
                        <span className="font-mono text-[10px] text-gray-400" title={r.wamId}>
                          ID: {r.wamId.slice(-8)}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}
        <div className="flex justify-between items-center pt-2 border-t text-xs text-gray-500">
          <span>Showing {filteredRecipients.length} of {recipients.length} recipients</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 border rounded-lg text-gray-700 hover:bg-gray-100 transition"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
