import React, { useEffect, useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { getError } from "./unitHelpers";
const TYPES = ["QUANTITY", "WEIGHT", "LENGTH", "AREA", "VOLUME", "TIME"];

export function CreateStockUnit({ api, unit, onClose, onSaved }) {
  const [form, setForm] = useState({
      name: "",
      symbol: "",
      unitType: "QUANTITY",
      description: "",
      isActive: true,
    }),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  useEffect(
    () =>
      setForm(
        unit
          ? { ...unit }
          : {
              name: "",
              symbol: "",
              unitType: "QUANTITY",
              description: "",
              isActive: true,
            },
      ),
    [unit],
  );
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name.trim(),
        symbol: form.symbol.trim(),
        unitType: form.unitType,
        description: (form.description || "").trim(),
        isActive: form.isActive,
      };
      if (unit?._id) await axios.put(`/stock-units/${unit._id}`, payload);
      else await api.post("/stock-units", payload);
      onSaved();
    } catch (e) {
      setError(getError(e));
    } finally {
      setSaving(false);
    }
  };
  const field =
    "h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal text-slate-700 outline-none focus:border-[#6F9932]";
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl"
      >
        <div className="flex justify-between border-b px-6 py-5">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              {unit ? "Edit Stock Unit" : "Create Stock Unit"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter measurement unit details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400"
          >
            <X size={18} />
          </button>
        </div>
        <div className="grid gap-4 p-6 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-semibold text-slate-600">
            Unit Name *
            <input
              required
              maxLength="80"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="e.g. Kilogram"
              className={field}
            />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-slate-600">
            Unit Symbol *
            <input
              required
              maxLength="20"
              value={form.symbol}
              onChange={(e) => set("symbol", e.target.value)}
              placeholder="e.g. Kg"
              className={field}
            />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-slate-600">
            Unit Type *
            <select
              value={form.unitType}
              onChange={(e) => set("unitType", e.target.value)}
              className={field}
            >
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-slate-600">
            Description
            <input
              value={form.description || ""}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Optional description"
              className={field}
            />
          </label>
          <label className="sm:col-span-2 flex items-start gap-3 rounded-lg border p-3">
            <input
              type="checkbox"
              checked={form.isActive !== false}
              onChange={(e) => set("isActive", e.target.checked)}
              className="mt-1 accent-[#6F9932]"
            />
            <span>
              <b className="block text-sm text-slate-700">Active unit</b>
              <small className="text-xs text-slate-500">
                Allow this unit in inventory transactions.
              </small>
            </span>
          </label>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t bg-slate-50 p-4 px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border bg-white px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            className="rounded-lg bg-[#6F9932] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : unit ? "Update Unit" : "Create Unit"}
          </button>
        </div>
      </form>
    </div>
  );
}
