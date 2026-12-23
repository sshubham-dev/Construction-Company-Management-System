import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import Select from "react-select";
import { toast } from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

const TABS = [
  { value: "ALL", label: "All Configurations" },
  { value: "PENDING", label: "Pending" },
  { value: "DRAFT", label: "Draft" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const ConfiguredWarehouseItems = () => {
  const navigate = useNavigate();
  const { storeId } = useParams();

  const [items, setItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [categories, setCategories] = useState([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");

  const [groupId, setGroupId] = useState(null);
  const [categoryId, setCategoryId] = useState(null);
  const [itemType, setItemType] = useState(null);
  const [procurementMode, setProcurementMode] = useState(null);

  const [selectedItems, setSelectedItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const fetchGroups = async () => {
    try {
      const res = await axios.get("/api/v1/stock-group");
      setGroups(res.data.data || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load stock groups.");
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await axios.get("/api/v1/stock-category");
      setCategories(res.data.data || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load categories.");
    }
  };

  useEffect(() => {
    fetchGroups();
    fetchCategories();
  }, []);

  const fetchItems = async () => {
    try {
      setLoading(true);

      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: search.trim() || undefined,
        setupStatus:
          status === "ALL" || status === "INACTIVE" ? undefined : status,
        isActive: status === "INACTIVE" ? false : undefined,
        groupId: groupId?.value || undefined,
        categoryId: categoryId?.value || undefined,
        itemType: itemType?.value || undefined,
        procurementMode: procurementMode?.value || undefined,
      };

      const res = await axios.get(`${BASE_URL}/${storeId}/items`, {
        params,
      });

      const result = res.data.data || {};

      setItems(result.data || []);

      setPagination((prev) => ({
        ...prev,
        ...(result.pagination || {}),
      }));

      setSelectedItems([]);
    } catch (error) {
      console.error(error);
      toast.error(
        error.response?.data?.message ||
          "Failed to fetch warehouse configurations.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (storeId) fetchItems();
  }, [
    storeId,
    status,
    search,
    groupId,
    categoryId,
    itemType,
    procurementMode,
    pagination.page,
    pagination.limit,
  ]);

  const groupOptions = useMemo(
    () =>
      groups
        .filter((group) => group.isActive !== false)
        .map((group) => ({
          value: group._id,
          label: group.name,
        })),
    [groups],
  );

  const categoryOptions = useMemo(
    () =>
      categories
        .filter((category) => {
          if (category.isActive === false) return false;

          if (groupId?.value) {
            return (
              String(category.groupId?._id || category.groupId) ===
              String(groupId.value)
            );
          }

          return true;
        })
        .map((category) => ({
          value: category._id,
          label: category.name,
        })),
    [categories, groupId],
  );

  const itemTypeOptions = [
    { value: "INVENTORY", label: "Inventory" },
    { value: "MATERIAL", label: "Material" },
    { value: "ASSET", label: "Asset" },
  ];

  const procurementOptions = [
    { value: "STORE_STOCK", label: "Store Stock" },
    { value: "DIRECT_PROCUREMENT", label: "Direct Procurement" },
    { value: "BOTH", label: "Both" },
  ];

  const getItem = (row) => row.item || {};

  // Backend returns configuration fields directly on row.
  const getConfig = (row) => row || {};

  const getItemId = (row) => getItem(row)._id;

  const getRate = (row, field) => getConfig(row)?.pricing?.[field] ?? 0;

  const getStockSetting = (row, field) =>
    getConfig(row)?.stockSettings?.[field] ?? 0;

  const getOpeningStock = (row) => getConfig(row)?.openingStock || {};

  const getOpeningStockLabel = (row) => {
    const opening = getOpeningStock(row);

    if (opening.status === "POSTED") return "Posted";
    if (opening.status === "DRAFT") return "Draft";

    return "Not Set";
  };

  const selectableItems =
    status === "PENDING"
      ? items.filter((row) => getConfig(row).setupStatus === "PENDING")
      : [];

  const selectableIds = selectableItems.map(getItemId).filter(Boolean);

  const allSelected =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedItems.includes(id));

  const toggleItem = (id) => {
    setSelectedItems((prev) =>
      prev.includes(id)
        ? prev.filter((itemId) => itemId !== id)
        : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedItems((prev) =>
        prev.filter((id) => !selectableIds.includes(id)),
      );
    } else {
      setSelectedItems((prev) => [...new Set([...prev, ...selectableIds])]);
    }
  };

  const changeTab = (value) => {
    setStatus(value);
    setSelectedItems([]);
    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));
  };

  const resetFilters = () => {
    setSearch("");
    setGroupId(null);
    setCategoryId(null);
    setItemType(null);
    setProcurementMode(null);
    setSelectedItems([]);

    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));
  };

  const openPublishPage = () => {
    if (!selectedItems.length) {
      return toast.error("Select pending items first.");
    }

    navigate(`/erp/inventory/warehouse-item-configuration/${storeId}/publish`, {
      state: { itemIds: selectedItems },
    });
  };

  const openDetail = (itemId) => {
    navigate(
      `/erp/inventory/warehouse-item-configuration/${storeId}/items/${itemId}`,
    );
  };

  const openUnconfigured = () => {
    navigate(
      `/erp/inventory/warehouse-item-configuration/${storeId}/unconfigured`,
    );
  };

  const openBulkUpdate = () => {
    navigate(
      `/erp/inventory/warehouse-item-configuration/${storeId}/bulk-update`,
    );
  };

  const statusClass = (config) => {
    if (config.isActive === false) {
      return "bg-red-50 text-red-700";
    }

    if (config.setupStatus === "PENDING") {
      return "bg-gray-100 text-gray-700";
    }

    if (config.setupStatus === "DRAFT") {
      return "bg-amber-100 text-amber-800";
    }

    return "bg-green-100 text-green-800";
  };

  const getStatusLabel = (config) => {
    if (config.isActive === false) return "Inactive";
    return config.setupStatus || "-";
  };

  return (
    <div className="p-4 space-y-5">
      {/* HEADER */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <button
            onClick={() =>
              navigate(`/erp/inventory/warehouse-item-configuration/${storeId}`)
            }
            className="text-sm text-green-700 hover:underline mb-2"
          >
            ← Back to Dashboard
          </button>

          <h2 className="text-2xl font-bold text-gray-800">
            Warehouse Item Configuration
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Manage item pricing, stock levels and warehouse configurations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* <button
            onClick={openBulkUpdate}
            className="px-4 py-2.5 border border-green-700 text-green-700 rounded-lg text-sm font-medium hover:bg-green-50"
          >
            Bulk Update
          </button> */}

          <button
            onClick={openUnconfigured}
            className="px-4 py-2.5 bg-green-700 hover:bg-green-800 text-white rounded-lg text-sm font-medium"
          >
            + Configure New Items
          </button>
        </div>
      </div>

      {/* STATUS TABS */}
      <div className="bg-white border rounded-xl p-2 overflow-x-auto">
        <div className="flex gap-2 min-w-max">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => changeTab(tab.value)}
              className={`px-4 py-2.5 rounded-lg text-sm font-medium transition ${
                status === tab.value
                  ? "bg-green-700 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* FILTERS */}
      <div className="bg-white border rounded-xl p-4 space-y-4">
        <div className="flex justify-between items-center gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Search & Filters</h3>
            <p className="text-xs text-gray-500 mt-1">
              Narrow down items using the available filters.
            </p>
          </div>

          <button
            onClick={resetFilters}
            className="text-sm text-green-700 hover:underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Search item or code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            className="w-full border rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-green-100 focus:border-green-600"
          />

          <Select
            placeholder="All Groups"
            options={groupOptions}
            value={groupId}
            onChange={(option) => {
              setGroupId(option);
              setCategoryId(null);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            isClearable
          />

          <Select
            placeholder="All Categories"
            options={categoryOptions}
            value={categoryId}
            onChange={(option) => {
              setCategoryId(option);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            isClearable
          />

          <Select
            placeholder="All Item Types"
            options={itemTypeOptions}
            value={itemType}
            onChange={(option) => {
              setItemType(option);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            isClearable
          />

          <Select
            placeholder="Procurement Mode"
            options={procurementOptions}
            value={procurementMode}
            onChange={(option) => {
              setProcurementMode(option);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            isClearable
          />
        </div>
      </div>

      {/* LIST HEADER */}
      <div className="bg-white border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-800">
            {TABS.find((tab) => tab.value === status)?.label}
          </h3>

          <p className="text-sm text-gray-500 mt-1">
            {pagination.total || 0} configurations found
          </p>
        </div>

        {status === "PENDING" && selectedItems.length > 0 && (
          <button
            onClick={openPublishPage}
            className="bg-green-700 hover:bg-green-800 text-white px-5 py-2.5 rounded-lg text-sm font-medium"
          >
            Review & Publish ({selectedItems.length})
          </button>
        )}
      </div>

      {/* TABLE */}
      <div className="bg-white border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1250px] text-sm">
            <thead className="bg-gray-50 text-gray-600 border-b">
              <tr>
                {status === "PENDING" && (
                  <th className="p-3 text-center w-12">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      disabled={!selectableIds.length}
                    />
                  </th>
                )}

                <th className="p-3 text-left">Item</th>
                <th className="p-3 text-left">Code</th>
                <th className="p-3 text-left">Group</th>
                <th className="p-3 text-left">Category</th>
                <th className="p-3 text-right">Purchase Rate</th>
                <th className="p-3 text-right">Issue Rate</th>
                <th className="p-3 text-center">Min / Max</th>
                <th className="p-3 text-left">Opening Stock</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={status === "PENDING" ? 11 : 9}
                    className="p-12 text-center text-gray-500"
                  >
                    Loading configurations...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={status === "PENDING" ? 11 : 9}
                    className="p-12 text-center"
                  >
                    <p className="font-medium text-gray-700">
                      No configurations found.
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Try changing your filters or selecting another tab.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const item = getItem(row);
                  const config = getConfig(row);
                  const id = item._id;
                  const isPending =
                    config.setupStatus === "PENDING" &&
                    config.isActive !== false;

                  return (
                    <tr
                      key={config._id || id}
                      className="border-b last:border-0 hover:bg-gray-50"
                    >
                      {status === "PENDING" && (
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedItems.includes(id)}
                            disabled={!isPending}
                            onChange={() => toggleItem(id)}
                          />
                        </td>
                      )}

                      <td className="p-3">
                        <div className="font-medium text-gray-800">
                          {item.name || "-"}
                        </div>
                        <div className="text-xs text-gray-400 mt-1">
                          {item.itemType || "-"}
                        </div>
                      </td>

                      <td className="p-3 text-gray-600">{item.code || "-"}</td>

                      <td className="p-3 text-gray-600">
                        {row.group?.name || "-"}
                      </td>

                      <td className="p-3 text-gray-600">
                        {row.category?.name || "-"}
                      </td>

                      <td className="p-3 text-right tabular-nums">
                        ₹{" "}
                        {Number(
                          getRate(row, "defaultPurchaseRate"),
                        ).toLocaleString("en-IN")}
                      </td>

                      <td className="p-3 text-right tabular-nums">
                        ₹{" "}
                        {Number(getRate(row, "issueRate")).toLocaleString(
                          "en-IN",
                        )}
                      </td>

                      <td className="p-3 text-center text-gray-600">
                        {getStockSetting(row, "minimumLevel")}
                        {" / "}
                        {getStockSetting(row, "maximumLevel")}
                      </td>

                      <td className="p-3">
                        <div className="font-medium text-gray-800">
                          {getOpeningStock(row).quantity ?? "-"}
                        </div>

                        <span
                          className={`inline-block mt-1 px-2 py-1 rounded text-xs ${
                            getOpeningStockLabel(row) === "Posted"
                              ? "bg-green-50 text-green-700"
                              : getOpeningStockLabel(row) === "Draft"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {getOpeningStockLabel(row)}
                        </span>
                      </td>

                      <td className="p-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${statusClass(
                            config,
                          )}`}
                        >
                          {getStatusLabel(config)}
                        </span>
                      </td>

                      <td className="p-3 text-right">
                        <button
                          onClick={() => openDetail(id)}
                          className="text-green-700 hover:text-green-900 font-medium"
                        >
                          View / Edit
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="border-t p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-gray-500">
            Page {pagination.page} of {pagination.totalPages || 1}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pagination.limit}
              onChange={(e) =>
                setPagination((prev) => ({
                  ...prev,
                  page: 1,
                  limit: Number(e.target.value),
                }))
              }
              className="border rounded-lg px-2 py-2 text-sm"
            >
              <option value="10">10 / page</option>
              <option value="20">20 / page</option>
              <option value="50">50 / page</option>
              <option value="100">100 / page</option>
            </select>

            <button
              disabled={pagination.page <= 1 || loading}
              onClick={() =>
                setPagination((prev) => ({
                  ...prev,
                  page: prev.page - 1,
                }))
              }
              className="border rounded-lg px-3 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>

            <button
              disabled={
                pagination.page >= (pagination.totalPages || 1) || loading
              }
              onClick={() =>
                setPagination((prev) => ({
                  ...prev,
                  page: prev.page + 1,
                }))
              }
              className="border rounded-lg px-3 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* PENDING ACTION BAR */}
      {status === "PENDING" && selectedItems.length > 0 && (
        <div className="sticky bottom-3 z-20 bg-white border border-green-200 shadow-lg rounded-xl p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-gray-700">
            <span className="font-semibold text-green-700">
              {selectedItems.length}
            </span>{" "}
            pending items selected
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setSelectedItems([])}
              className="border rounded-lg px-4 py-2 text-sm"
            >
              Clear
            </button>

            <button
              onClick={openPublishPage}
              className="bg-green-700 hover:bg-green-800 text-white rounded-lg px-5 py-2 text-sm font-medium"
            >
              Review & Publish
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConfiguredWarehouseItems;
