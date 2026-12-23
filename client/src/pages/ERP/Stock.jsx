import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useParams } from "react-router-dom";

const API = "/api/v1/stock/dashboard";

const Stock = () => {
  const { id } = useParams();
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(id || "");
  const [period, setPeriod] = useState("30");

  const [summary, setSummary] = useState({});
  const [movement, setMovement] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [topConsumed, setTopConsumed] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("ALL");
  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  // =====================================
  // FETCH STORES
  // =====================================

  const fetchStores = async () => {
    try {
      setLoadingStores(true);

      const res = await axios.get(`${API}/stores`);
      const list = res.data?.data || [];
      console.log(res.data);

      setStores(list);

      if (list.length > 0) {
        setStoreId((current) => current || list[0]._id);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load stores");
    } finally {
      setLoadingStores(false);
    }
  };

  // =====================================
  // FETCH DASHBOARD DATA
  // =====================================

  const fetchDashboard = useCallback(async () => {
    if (!storeId) return;

    try {
      setLoadingDashboard(true);

      const params = { storeId, period };

      const [summaryRes, movementRes, lowStockRes, consumedRes, recentRes] =
        await Promise.all([
          axios.get(`${API}/summary`, { params }),
          axios.get(`${API}/movement`, { params }),
          axios.get(`${API}/low-stock`, { params }),
          axios.get(`${API}/top-consumed`, { params }),
          axios.get(`${API}/recent-transactions`, {
            params: { storeId, limit: 10 },
          }),
        ]);

      setSummary(summaryRes.data?.data || {});

      setMovement(movementRes.data?.data?.movement || []);

      setLowStock(lowStockRes.data?.data || []);

      setTopConsumed(consumedRes.data?.data?.items || []);

      setRecentTransactions(recentRes.data?.data || []);
      console.log(summaryRes.data?.data);
      console.log(movementRes.data?.data?.movement);
      console.log(lowStockRes.data?.data);
      console.log(consumedRes.data?.data?.items);
      console.log(recentRes.data?.data);
    } catch (error) {
      toast.error(error.response?.data?.message || "Dashboard loading failed");
    } finally {
      setLoadingDashboard(false);
    }
  }, [storeId, period]);

  useEffect(() => {
    fetchStores();
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Group can be returned as item.groupId (low-stock API),
  // groupId (top-consumed API), or group by other API response shapes.
  const getItemGroup = (row) =>
    row?.item?.groupId || row?.groupId || row?.group || null;

  const groupOptions = [
    { value: "ALL", label: "All Groups" },
    ...Array.from(
      new Map(
        [...lowStock, ...topConsumed]
          .map((row) => getItemGroup(row))
          .filter((group) => group?._id)
          .map((group) => [
            String(group._id),
            {
              value: String(group._id),
              label: group.name || "Unnamed Group",
            },
          ]),
      ).values(),
    ),
  ];

  // =====================================
  // FORMATTERS
  // =====================================

  const formatNumber = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });

  const formatCurrency = (value) =>
    `₹ ${Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const filterByGroup = (items = []) => {
    if (selectedGroup === "ALL") return items;

    return items.filter((row) => {
      const group = getItemGroup(row);
      return group?._id && String(group._id) === String(selectedGroup);
    });
  };

  const filteredLowStock = filterByGroup(lowStock);
  const filteredTopConsumed = filterByGroup(topConsumed);

  const selectedStore = stores.find((store) => store._id === storeId);

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 space-y-6">
      {/* HEADER */}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">
            Stock Dashboard
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Inventory overview and stock movements
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            disabled={loadingStores}
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm min-w-52 outline-none focus:ring-2 focus:ring-green-600"
          >
            <option value="">
              {loadingStores ? "Loading stores..." : "Select Store"}
            </option>

            {stores.map((store) => (
              <option key={store._id} value={store._id}>
                {store.name} ({store.type})
              </option>
            ))}
          </select>

          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm bg-white"
          >
            {groupOptions.map((group) => (
              <option key={group.value} value={group.value}>
                {group.label}
              </option>
            ))}
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-green-600"
          >
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </select>

          <button
            onClick={fetchDashboard}
            disabled={!storeId || loadingDashboard}
            className="px-4 py-2 rounded-lg bg-[#6F9932] text-white text-sm hover:bg-[#4D7519] disabled:opacity-50"
          >
            {loadingDashboard ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {!loadingStores && stores.length === 0 && (
        <EmptyState message="No active stores found." />
      )}

      {storeId && (
        <>
          {/* SELECTED STORE */}

          <div className="flex items-center gap-2 text-sm text-gray-600">
            <span className="font-medium text-gray-800">
              {selectedStore?.name}
            </span>

            <span className="rounded-full bg-green-100 text-green-700 px-2 py-1 text-xs">
              {selectedStore?.type}
            </span>
          </div>

          {loadingDashboard && (
            <div className="text-sm text-gray-500">Updating dashboard...</div>
          )}

          {/* KPI CARDS */}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <KpiCard
              title="Total Items"
              value={formatNumber(summary.totalItems)}
              icon="📦"
              color="blue"
            />

            {/* <KpiCard
              title="Total Quantity"
              value={formatNumber(summary.totalQty)}
              icon="📊"
              color="green"
            /> */}

            <KpiCard
              title="Stock Value"
              value={formatCurrency(summary.totalValue)}
              icon="₹"
              color="purple"
            />

            {/* <KpiCard
              title="Available Quantity"
              value={formatNumber(summary.availableQty)}
              icon="✓"
              color="green"
            /> */}

            {/* <KpiCard
              title="Reserved Quantity"
              value={formatNumber(summary.reservedQty)}
              icon="🔒"
              color="orange"
            /> */}

            <KpiCard
              title="Low / Out of Stock"
              value={`${formatNumber(summary.lowStockCount)} / ${formatNumber(summary.outOfStockCount)}`}
              icon="⚠"
              color="red"
            />
          </div>

          {/* MOVEMENT CHART */}

          <Section
            title="Stock Movement"
            subtitle={`Stock IN and OUT during the last ${period} days`}
          >
            <MovementChart data={movement} />
          </Section>

          {/* LOW STOCK + TOP CONSUMED */}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <Section
              title="Low Stock Alerts"
              subtitle="Items at or below their reorder threshold"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-gray-500 text-left">
                      <th className="py-3">Item</th>
                      <th className="py-3">Available</th>
                      <th className="py-3">Reorder</th>
                      <th className="py-3">Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredLowStock.map((row, index) => (
                      <tr
                        key={row.item?._id || index}
                        className="border-b last:border-0"
                      >
                        <td className="py-3">
                          <p className="font-medium text-gray-800">
                            {row.item?.name || "Unknown item"}
                          </p>
                          <p className="text-xs text-gray-400">
                            {row.item?.code || ""}
                          </p>
                        </td>

                        <td className="py-3 text-red-600 font-medium">
                          {formatNumber(row.availableQty)}
                        </td>

                        <td className="py-3">
                          {formatNumber(row.reorderLevel || row.minimumLevel)}
                        </td>

                        <td className="py-3">
                          <StatusBadge
                            status={
                              row.availableQty <= 0
                                ? "Out of Stock"
                                : "Low Stock"
                            }
                          />
                        </td>
                      </tr>
                    ))}

                    {filteredLowStock.length === 0 && (
                      <TableEmpty colSpan={4} />
                    )}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section
              title="Top Consumed Items"
              subtitle={`Highest material consumption in ${period} days`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-gray-500 text-left">
                      <th className="py-3">Item</th>
                      <th className="py-3">Consumed Qty</th>
                      <th className="py-3">Value</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTopConsumed.map((item) => (
                      <tr key={item._id} className="border-b last:border-0">
                        <td className="py-3">
                          <p className="font-medium text-gray-800">
                            {item.name}
                          </p>
                          <p className="text-xs text-gray-400">{item.code}</p>
                        </td>

                        <td className="py-3 font-medium">
                          {formatNumber(item.consumedQty)} {item.unit || ""}
                        </td>

                        <td className="py-3">
                          {formatCurrency(item.consumedValue)}
                        </td>
                      </tr>
                    ))}

                    {filteredTopConsumed.length === 0 && (
                      <TableEmpty colSpan={3} />
                    )}
                  </tbody>
                </table>
              </div>
            </Section>
          </div>

          {/* RECENT TRANSACTIONS */}

          <Section
            title="Recent Stock Transactions"
            subtitle="Latest stock activity in selected store"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="border-b text-gray-500 text-left">
                    <th className="py-3">Date</th>
                    <th className="py-3">Item</th>
                    <th className="py-3">Source</th>
                    <th className="py-3">Direction</th>
                    <th className="py-3">Quantity</th>
                    <th className="py-3">Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {recentTransactions.map((transaction) => (
                    <tr
                      key={transaction._id}
                      className="border-b last:border-0"
                    >
                      <td className="py-3">{formatDate(transaction.date)}</td>

                      <td className="py-3 font-medium">
                        {transaction.itemId?.name || "-"}
                      </td>

                      <td className="py-3">
                        <SourceBadge source={transaction.source} />
                      </td>

                      <td className="py-3">
                        <span
                          className={
                            transaction.type === "IN"
                              ? "text-green-600 font-medium"
                              : "text-red-600 font-medium"
                          }
                        >
                          {transaction.type}
                        </span>
                      </td>

                      <td className="py-3">
                        {formatNumber(transaction.quantity)}
                      </td>

                      <td className="py-3 text-gray-500">
                        {transaction.transactionNumber || "-"}
                      </td>
                    </tr>
                  ))}

                  {recentTransactions.length === 0 && (
                    <TableEmpty colSpan={6} />
                  )}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
};

// =====================================
// KPI CARD
// =====================================

const KpiCard = ({ title, value, icon, color }) => {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    purple: "bg-purple-50 text-purple-600",
    orange: "bg-orange-50 text-orange-600",
    red: "bg-red-50 text-red-600",
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-500">{title}</p>

        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center ${colors[color]}`}
        >
          {icon}
        </div>
      </div>

      <p className="text-2xl font-semibold text-gray-800 mt-3">{value}</p>
    </div>
  );
};

// =====================================
// SECTION
// =====================================

const Section = ({ title, subtitle, children }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-5">
    <div className="mb-4">
      <h2 className="text-base font-semibold text-gray-800">{title}</h2>

      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
    </div>

    {children}
  </div>
);

// =====================================
// MOVEMENT CHART
// =====================================

const MovementChart = ({ data }) => {
  const maxValue = Math.max(
    1,
    ...data.flatMap((row) => [
      Number(row.stockIn || 0),
      Number(row.stockOut || 0),
    ]),
  );

  if (!data.length) {
    return (
      <div className="h-52 flex items-center justify-center text-sm text-gray-400">
        No stock movements found for this period.
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-5 mb-4 text-xs">
        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-green-600" />
          Stock IN
        </span>

        <span className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-red-500" />
          Stock OUT
        </span>
      </div>

      <div className="h-56 flex items-end gap-2 overflow-x-auto pb-2">
        {data.map((row) => {
          const inHeight = (Number(row.stockIn || 0) / maxValue) * 170;

          const outHeight = (Number(row.stockOut || 0) / maxValue) * 170;

          return (
            <div
              key={row.date}
              className="min-w-10 flex-1 flex flex-col items-center justify-end h-full"
              title={`${row.date}: IN ${row.stockIn}, OUT ${row.stockOut}`}
            >
              <div className="flex items-end gap-1 h-[170px]">
                <div
                  className="w-3 bg-green-600 rounded-t"
                  style={{
                    height: `${Math.max(inHeight, row.stockIn ? 2 : 0)}px`,
                  }}
                />

                <div
                  className="w-3 bg-red-500 rounded-t"
                  style={{
                    height: `${Math.max(outHeight, row.stockOut ? 2 : 0)}px`,
                  }}
                />
              </div>

              <span className="text-[10px] text-gray-400 mt-2 whitespace-nowrap">
                {new Date(row.date).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =====================================
// BADGES
// =====================================

const StatusBadge = ({ status }) => (
  <span
    className={`text-xs px-2 py-1 rounded-full ${
      status === "Out of Stock"
        ? "bg-red-100 text-red-700"
        : "bg-orange-100 text-orange-700"
    }`}
  >
    {status}
  </span>
);

const SourceBadge = ({ source }) => (
  <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700">
    {source || "-"}
  </span>
);

// =====================================
// EMPTY STATES
// =====================================

const TableEmpty = ({ colSpan }) => (
  <tr>
    <td colSpan={colSpan} className="text-center py-8 text-gray-400">
      No records found
    </td>
  </tr>
);

const EmptyState = ({ message }) => (
  <div className="bg-white border rounded-xl p-10 text-center text-gray-500">
    {message}
  </div>
);

export default Stock;
