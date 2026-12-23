import React, { useEffect, useMemo, useState } from "react";
import { Plus, Search, Pencil, Power, Trash2, RefreshCw } from "lucide-react";
import { CreateStockUnit } from "./CreateStockUnit";
import { getList, getError } from "./unitHelpers";

const TYPES = ["QUANTITY", "WEIGHT", "LENGTH", "AREA", "VOLUME", "TIME"];
export default function StockUnitMaster({ api }) {
  const [units, setUnits] = useState([]),
    [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(""),
    [type, setType] = useState("ALL"),
    [status, setStatus] = useState("ALL");
  const [modal, setModal] = useState({ open: false, unit: null }),
    [message, setMessage] = useState("");
  const load = async () => {
    setLoading(true);
    try {
      setUnits(getList(await api.get("/stock-units"), ["units"]));
    } catch (e) {
      setMessage(getError(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const rows = useMemo(
    () =>
      units.filter((u) => {
        const q = search.toLowerCase();
        return (
          (!q ||
            [u.name, u.symbol, u.description].some((v) =>
              String(v || "")
                .toLowerCase()
                .includes(q),
            )) &&
          (type === "ALL" || u.unitType === type) &&
          (status === "ALL" ||
            (status === "ACTIVE" ? u.isActive !== false : u.isActive === false))
        );
      }),
    [units, search, type, status],
  );
  const toggle = async (u) => {
    try {
      await api.put(`/stock-units/${u._id}`, {
        ...u,
        isActive: u.isActive === false,
      });
      await load();
    } catch (e) {
      setMessage(getError(e));
    }
  };
  const remove = async (u) => {
    if (!confirm(`Delete ${u.name}? Used units should be deactivated instead.`))
      return;
    try {
      await api.delete(`/stock-units/${u._id}`);
      setMessage("Unit deleted.");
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
            Stock Unit Master
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create and manage measurement units used across inventory.
          </p>
        </div>
        <button
          onClick={() => setModal({ open: true, unit: null })}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6F9932] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus size={17} /> Add New Unit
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
          ["Total Units", units.length],
          ["Active Units", units.filter((u) => u.isActive !== false).length],
          ["Inactive Units", units.filter((u) => u.isActive === false).length],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border bg-white p-4">
            <p className="text-xs text-slate-500">{l}</p>
            <b className="mt-1 block text-2xl text-slate-800">{v}</b>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-3 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search unit name or symbol..."
              className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#6F9932]"
            />
          </div>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="ALL">All unit types</option>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <button
            onClick={load}
            className="inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                {[
                  "Unit Name",
                  "Symbol",
                  "Unit Type",
                  "Description",
                  "Status",
                  "Actions",
                ].map((x) => (
                  <th key={x} className="px-5 py-3">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="p-12 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-12 text-center text-slate-400">
                    No stock units found.
                  </td>
                </tr>
              ) : (
                rows.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {u.name}
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded bg-slate-100 px-2 py-1">
                        {u.symbol}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{u.unitType}</td>
                    <td className="px-5 py-4 text-slate-500">
                      {u.description || "—"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={
                          u.isActive === false
                            ? "text-slate-400"
                            : "text-green-700"
                        }
                      >
                        {u.isActive === false ? "Inactive" : "Active"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          title="Edit"
                          onClick={() => setModal({ open: true, unit: u })}
                          className="rounded p-2 text-slate-400 hover:bg-green-50 hover:text-green-700"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          title="Activate / Deactivate"
                          onClick={() => toggle(u)}
                          className="rounded p-2 text-slate-400 hover:bg-green-50"
                        >
                          <Power size={16} />
                        </button>
                        <button
                          title="Delete"
                          onClick={() => remove(u)}
                          className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <footer className="border-t bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
          Showing {rows.length} of {units.length} units
        </footer>
      </div>
      {modal.open && (
        <CreateStockUnit
          api={api}
          unit={modal.unit}
          onClose={() => setModal({ open: false, unit: null })}
          onSaved={async () => {
            setModal({ open: false, unit: null });
            setMessage("Unit saved successfully.");
            await load();
          }}
        />
      )}
    </section>
  );
}
