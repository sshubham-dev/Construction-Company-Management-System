import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  RefreshCw,
  ArrowLeftRight,
  Info,
} from "lucide-react";
import { CreateGlobalUnitConversion } from "./CreateGlobalUnitConversion";
import { getList, getError } from "./unitHelpers";

export default function GlobalUnitConversion({ api }) {
  const [units, setUnits] = useState([]),
    [rules, setRules] = useState([]),
    [loading, setLoading] = useState(true),
    [search, setSearch] = useState(""),
    [modal, setModal] = useState({ open: false, conversion: null }),
    [message, setMessage] = useState("");
  const load = async () => {
    setLoading(true);
    try {
      const [u, c] = await Promise.all([
        api.get("/stock-units"),
        api.get("/stock-unit-conversions"),
      ]);
      setUnits(getList(u, ["units"]));
      setRules(getList(c, ["conversions"]));
    } catch (e) {
      setMessage(getError(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const map = useMemo(() => new Map(units.map((u) => [u._id, u])), [units]);
  const findUnit = (v) => (v && typeof v === "object" ? v : map.get(v));
  const rows = rules.filter((r) => {
    const a = findUnit(r.fromUnitId),
      b = findUnit(r.toUnitId),
      q = search.toLowerCase();
    return (
      !q ||
      [a?.name, a?.symbol, b?.name, b?.symbol, r.description].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      )
    );
  });
  const remove = async (r) => {
    if (!confirm("Delete this conversion rule?")) return;
    try {
      await api.delete(`/stock-unit-conversions/${r._id}`);
      setMessage("Conversion deleted.");
      await load();
    } catch (e) {
      setMessage(getError(e));
    }
  };
  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#6F9932]">
            Inventory / Configuration
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-800">
            Global Unit Conversion
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Set standard conversion factors for compatible measurement units.
          </p>
        </div>
        <button
          onClick={() => setModal({ open: true, conversion: null })}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6F9932] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus size={17} /> Add Conversion
        </button>
      </header>
      {message && (
        <div className="flex justify-between rounded-lg bg-[#f4f8ee] p-3 text-sm text-[#4e702b]">
          {message}
          <button onClick={() => setMessage("")}>×</button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Total Rules", rules.length],
          ["Active Rules", rules.filter((r) => r.isActive !== false).length],
          ["Active Units", units.filter((u) => u.isActive !== false).length],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border bg-white p-4">
            <p className="text-xs text-slate-500">{l}</p>
            <b className="mt-1 block text-2xl text-slate-800">{v}</b>
          </div>
        ))}
      </div>
      <div className="flex gap-3 rounded-xl border border-[#e1e9d7] bg-[#f6f9f1] p-4">
        <Info size={18} className="mt-0.5 shrink-0 text-[#6F9932]" />
        <p className="text-sm leading-6 text-slate-600">
          <b className="text-slate-700">Formula:</b> Target quantity = Source
          quantity × Conversion factor. Reverse conversion uses the reciprocal.
          Use item-specific rules for packaging, such as 1 cement bag = 50 Kg.
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-3 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search units or description..."
              className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#6F9932]"
            />
          </div>
          <button
            onClick={load}
            className="inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                {[
                  "From Unit",
                  "",
                  "To Unit",
                  "Factor",
                  "Description",
                  "Status",
                  "Actions",
                ].map((v, i) => (
                  <th key={i} className="px-5 py-3">
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="p-12 text-center text-slate-400">
                    Loading conversion rules...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-12 text-center text-slate-400">
                    No conversion rules found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const a = findUnit(r.fromUnitId),
                    b = findUnit(r.toUnitId);
                  return (
                    <tr key={r._id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold text-slate-700">
                        {a ? `${a.name} (${a.symbol})` : "Unavailable"}
                      </td>
                      <td className="px-3 text-[#6F9932]">
                        <ArrowLeftRight size={17} />
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-700">
                        {b ? `${b.name} (${b.symbol})` : "Unavailable"}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded bg-[#f1f6e9] px-2 py-1.5 font-semibold text-[#557b2a]">
                          {Number(r.conversionFactor).toLocaleString("en-IN", {
                            maximumFractionDigits: 8,
                          })}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-500">
                        {r.description || "—"}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={
                            r.isActive === false
                              ? "text-slate-400"
                              : "text-green-700"
                          }
                        >
                          {r.isActive === false ? "Inactive" : "Active"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <button
                            title="Edit"
                            onClick={() =>
                              setModal({ open: true, conversion: r })
                            }
                            className="rounded p-2 text-slate-400 hover:bg-green-50 hover:text-green-700"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            title="Delete"
                            onClick={() => remove(r)}
                            className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <footer className="border-t bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
          Showing {rows.length} of {rules.length} conversion rules
        </footer>
      </div>
      {modal.open && (
        <CreateGlobalUnitConversion
          api={api}
          units={units}
          conversion={modal.conversion}
          onClose={() => setModal({ open: false, conversion: null })}
          onSaved={async () => {
            setModal({ open: false, conversion: null });
            setMessage("Conversion saved.");
            await load();
          }}
        />
      )}
    </section>
  );
}
