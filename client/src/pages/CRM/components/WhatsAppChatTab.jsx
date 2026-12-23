import { useState, useEffect, useRef } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FaWhatsapp, FaCheck, FaCheckDouble } from "react-icons/fa";
import { FiSend, FiRefreshCw } from "react-icons/fi";

export default function WhatsAppChatTab({ lead, onOpenSendModal }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inlineText, setInlineText] = useState("");
  const [sending, setSending] = useState(false);
  const chatScrollRef = useRef(null);

  useEffect(() => {
    if (!lead?._id) return;

    // 1. Initial fetch with loading indicator
    fetchMessages(true);

    // 2. Real-time auto-polling every 3.5s to capture customer replies & status transitions (delivered/read)
    // const interval = setInterval(() => {
    //   fetchMessages(false);
    // }, 5500);

    // return () => clearInterval(interval);
  }, [lead?._id]);

  useEffect(() => {
    // Scroll to bottom when messages change
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const fetchMessages = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await axios.get(`/api/v1/whatsapp/history/${lead._id}`);
      setMessages(res.data?.messages || []);
    } catch (err) {
      console.error("Failed to load WhatsApp history:", err);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleSendInline = async (e) => {
    e?.preventDefault();
    if (!inlineText.trim()) return;

    setSending(true);
    try {
      const res = await axios.post("/api/v1/whatsapp/send", {
        leadId: lead._id,
        messageType: "text",
        text: inlineText.trim(),
      });
      toast.success("WhatsApp message sent!");
      setInlineText("");
      if (res.data?.data) {
        setMessages((prev) => [...prev, res.data.data]);
      } else {
        fetchMessages(false);
      }
    } catch (err) {
      const errorMsg =
        err?.response?.data?.error ||
        err?.response?.data?.details?.message ||
        "Failed to send message.";
      toast.error(errorMsg);
    } finally {
      setSending(false);
    }
  };

  const renderStatus = (status) => {
    switch (status) {
      case "read":
        return (
          <span title="Read (Blue Double Tick)">
            <FaCheckDouble className="text-sky-500 inline text-xs ml-1 font-bold" />
          </span>
        );
      case "delivered":
        return (
          <span title="Delivered (Double Tick)">
            <FaCheckDouble className="text-gray-400 inline text-xs ml-1" />
          </span>
        );
      case "sent":
        return (
          <span title="Sent (Single Tick)">
            <FaCheck className="text-gray-400 inline text-xs ml-1" />
          </span>
        );
      case "failed":
        return (
          <span className="text-red-500 text-xs ml-1 font-bold" title="Failed to deliver">
            ⚠️
          </span>
        );
      default:
        return (
          <span className="text-gray-400 text-xs ml-1" title="Queued">
            🕒
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-xl shadow border flex flex-col h-[520px]">
      {/* HEADER BAR */}
      <div className="p-3 border-b flex items-center justify-between bg-gray-50 rounded-t-xl">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-green-500 text-white flex items-center justify-center font-bold">
            <FaWhatsapp className="text-lg" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-gray-800">
                {lead?.name || "Customer"}
              </p>
              <span className="flex items-center gap-1 text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Live
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {lead?.contact?.whatsapp || lead?.contact?.phoneNo || "No number"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchMessages(true)}
            disabled={loading}
            className="p-1.5 text-gray-500 hover:text-gray-700 rounded-md hover:bg-gray-200 transition"
            title="Refresh messages"
          >
            <FiRefreshCw className={`text-sm ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={onOpenSendModal}
            className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold rounded-md shadow-sm transition flex items-center gap-1.5"
          >
            <FaWhatsapp className="text-sm" />
            Send Template
          </button>
        </div>
      </div>

      {/* CHAT BUBBLES LIST */}
      <div
        ref={chatScrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#E5DDD5]/30 scroll-smooth"
      >
        {loading && messages.length === 0 ? (
          <p className="text-center text-xs text-gray-500 pt-8">Loading WhatsApp messages...</p>
        ) : messages.length === 0 ? (
          <div className="text-center text-gray-400 text-xs py-12">
            <FaWhatsapp className="text-4xl mx-auto mb-2 text-gray-300" />
            <p>No WhatsApp messages exchanged with this lead yet.</p>
            <p className="text-gray-500 mt-1">
              Click &quot;Send Template&quot; above to initiate a conversation.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isOutbound = msg.direction === "outbound";
            return (
              <div
                key={msg._id || idx}
                className={`flex flex-col ${isOutbound ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[75%] rounded-lg px-3 py-2 text-xs shadow-sm relative ${
                    isOutbound
                      ? "bg-[#DCF8C6] text-gray-900 border border-green-200"
                      : "bg-white text-gray-900 border border-gray-200"
                  }`}
                >
                  {msg.templateName && (
                    <span className="block text-[10px] font-semibold text-green-800 uppercase tracking-wider mb-1">
                      Template: {msg.templateName}
                    </span>
                  )}

                  <p className="whitespace-pre-wrap leading-relaxed">
                    {msg.content?.text || msg.content?.caption || "[Media message]"}
                  </p>

                  {msg.content?.mediaUrl && (
                    <a
                      href={msg.content.mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 underline text-[11px] block mt-1"
                    >
                      📎 View Attachment ({msg.content.fileName || "File"})
                    </a>
                  )}

                  <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-gray-500">
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {isOutbound && renderStatus(msg.status)}
                  </div>
                </div>

                {msg.error && (
                  <span className="text-[10px] text-red-500 mt-0.5 max-w-[75%] text-right">
                    Failed: {msg.error.message}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* QUICK INLINE MESSAGE INPUT (FOR 24H ACTIVE WINDOW) */}
      <form onSubmit={handleSendInline} className="p-2 border-t bg-white flex items-center gap-2">
        <input
          type="text"
          value={inlineText}
          onChange={(e) => setInlineText(e.target.value)}
          placeholder="Type message (valid within 24h customer window)..."
          className="flex-1 border rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-green-500"
        />
        <button
          type="submit"
          disabled={sending || !inlineText.trim()}
          className="p-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition disabled:opacity-50"
          title="Send text message"
        >
          <FiSend className="text-sm" />
        </button>
      </form>
    </div>
  );
}
