import React, { useEffect, useMemo, useState } from "react";
import { X, ArrowLeftRight } from "lucide-react";
import { getError } from "./unitHelpers";
const EMPTY = {
  fromUnitId: "",
  toUnitId: "",
  conversionFactor: "",
  description: "",
  isActive: true,
};
const idOf = (v) =>
  v && typeof v === "object" ? v._id || v.id || "" : v || "";
export function CreateGlobalUnitConversion({
  api,
  units,
  conversion,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(EMPTY),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  useEffect(
    () =>
      setForm(
        conversion
          ? {
              ...EMPTY,
              ...conversion,
              fromUnitId: idOf(conversion.fromUnitId),
              toUnitId: idOf(conversion.toUnitId),
            }
          : EMPTY,
      ),
    [conversion],
  );
  const active = useMemo(
      () => units.filter((u) => u.isActive !== false),
      [units],
    ),
    from = active.find((u) => u._id === form.fromUnitId),
    to = active.find((u) => u._id === form.toUnitId);
  const sameType = from && to && from.unitType === to.unitType,
    set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.fromUnitId === form.toUnitId)
      return setError("From Unit and To Unit cannot be the same.");
    if (!sameType)
      return setError("Global conversions require units of the same type.");
    if (!(Number(form.conversionFactor) > 0))
      return setError("Conversion factor must be greater than zero.");
    setSaving(true);
    try {
      const payload = {
        fromUnitId: form.fromUnitId,
        toUnitId: form.toUnitId,
        conversionFactor: Number(form.conversionFactor),
        description: form.description.trim(),
        isActive: form.isActive,
      };
      if (conversion?._id)
        await api.put(`/stock-unit-conversions/${conversion._id}`, payload);
      else await api.post("/stock-unit-conversions", payload);
      onSaved();
    } catch (e) {
      setError(getError(e));
    } finally {
      setSaving(false);
    }
  };
  const input =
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
              {conversion
                ? "Edit Global Conversion"
                : "Create Global Conversion"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Define how one unit converts into another.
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
        <div className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-semibold text-slate-600">
              From Unit *
              <select
                required
                value={form.fromUnitId}
                onChange={(e) => set("fromUnitId", e.target.value)}
                className={input}
              >
                <option value="">Select source</option>
                {active.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-600">
              To Unit *
              <select
                required
                value={form.toUnitId}
                onChange={(e) => set("toUnitId", e.target.value)}
                className={input}
              >
                <option value="">Select target</option>
                {active.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </select>
            </label>
          </div>
          {from && to && !sameType && (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Different unit types cannot be globally converted. Configure
              packaging conversions inside the Stock Item instead.
            </p>
          )}
          <label className="block space-y-1.5 text-xs font-semibold text-slate-600">
            Conversion Factor *
            <input
              required
              type="number"
              min="0.000001"
              step="any"
              value={form.conversionFactor}
              onChange={(e) => set("conversionFactor", e.target.value)}
              placeholder="e.g. 1000"
              className={input}
            />
            <small className="font-normal text-slate-400">
              Target units represented by 1 source unit.
            </small>
          </label>
          <label className="block space-y-1.5 text-xs font-semibold text-slate-600">
            Description
            <input
              value={form.description || ""}
              onChange={(e) => set("description", e.target.value)}
              placeholder="e.g. 1 Metric Ton = 1000 Kg"
              className={input}
            />
          </label>
          <div className="rounded-lg border border-dashed border-[#d8e4c9] bg-[#f7faf3] p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#81976a]">
              Conversion Preview
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
              1 {from?.symbol || "From"}{" "}
              <ArrowLeftRight size={16} className="text-[#6F9932]" />{" "}
              {form.conversionFactor || "—"} {to?.symbol || "To"}
            </div>
          </div>
          <label className="flex items-start gap-3 rounded-lg border p-3">
            <input
              type="checkbox"
              checked={form.isActive !== false}
              onChange={(e) => set("isActive", e.target.checked)}
              className="mt-1 accent-[#6F9932]"
            />
            <span>
              <b className="block text-sm text-slate-700">Active conversion</b>
              <small className="text-xs text-slate-500">
                Only active rules are used for conversions.
              </small>
            </span>
          </label>
          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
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
            {saving
              ? "Saving..."
              : conversion
                ? "Update Conversion"
                : "Create Conversion"}
          </button>
        </div>
      </form>
    </div>
  );
}
