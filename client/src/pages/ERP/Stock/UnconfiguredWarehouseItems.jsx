import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import Select from "react-select";
import { toast } from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

const UnconfiguredWarehouseItems = () => {
  const navigate = useNavigate();
  const { storeId } = useParams();

  const [items, setItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [categories, setCategories] = useState([]);

  const [search, setSearch] = useState("");
  const [groupId, setGroupId] = useState(null);
  const [categoryId, setCategoryId] = useState(null);
  const [itemType, setItemType] = useState(null);
  const [procurementMode, setProcurementMode] = useState(null);

  const [selectedItems, setSelectedItems] = useState([]);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  /* =================================
     FETCH GROUPS AND CATEGORIES
  ================================= */

  useEffect(() => {
    fetchGroups();
    fetchCategories();
  }, []);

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

  /* =================================
     FETCH UNCONFIGURED ITEMS
  ================================= */

  useEffect(() => {
    fetchItems();
  }, [
    storeId,
    pagination.page,
    pagination.limit,
    search,
    groupId,
    categoryId,
    itemType,
    procurementMode,
  ]);

  const fetchItems = async () => {
    try {
      setLoading(true);

      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: search.trim() || undefined,
        groupId: groupId?.value || undefined,
        categoryId: categoryId?.value || undefined,
        itemType: itemType?.value || undefined,
        procurementMode: procurementMode?.value || undefined,
      };

      const res = await axios.get(`${BASE_URL}/${storeId}/unconfigured-items`, {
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
        error.response?.data?.message || "Failed to fetch unconfigured items.",
      );
    } finally {
      setLoading(false);
    }
  };

  /* =================================
     FILTER OPTIONS
  ================================= */

  const groupOptions = useMemo(
    () =>
      groups
        .filter((g) => g.isActive !== false)
        .map((g) => ({
          value: g._id,
          label: g.name,
        })),
    [groups],
  );

  const categoryOptions = useMemo(
    () =>
      categories
        .filter((c) => {
          if (c.isActive === false) return false;

          if (groupId?.value) {
            return (
              String(c.groupId?._id || c.groupId) === String(groupId.value)
            );
          }

          return true;
        })
        .map((c) => ({
          value: c._id,
          label: c.name,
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

  /* =================================
     SEARCH
  ================================= */

  const handleSearch = (value) => {
    setSearch(value);

    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));
  };

  /* =================================
     SELECTION
  ================================= */

  const toggleItem = (id) => {
    setSelectedItems((prev) =>
      prev.includes(id)
        ? prev.filter((itemId) => itemId !== id)
        : [...prev, id],
    );
  };

  const allSelected =
    items.length > 0 && items.every((item) => selectedItems.includes(item._id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedItems((prev) =>
        prev.filter((id) => !items.some((item) => item._id === id)),
      );
    } else {
      setSelectedItems((prev) => [
        ...new Set([...prev, ...items.map((item) => item._id)]),
      ]);
    }
  };

  /* =================================
     GENERATE CONFIGURATIONS
  ================================= */

  const handleGenerate = async () => {
    if (!selectedItems.length) {
      return toast.error("Please select items first.");
    }

    if (selectedItems.length > 500) {
      return toast.error("Maximum 500 items can be configured at once.");
    }

    try {
      setGenerating(true);

      const res = await axios.post(`${BASE_URL}/${storeId}/generate`, {
        itemIds: selectedItems,
      });

      const result = res.data.data || {};

      toast.success(
        `${result.created || 0} configurations generated successfully.`,
      );

      navigate(
        `/erp/inventory/warehouse-item-configuration/${storeId}/configure`,
      );

      if (result.alreadyConfigured > 0) {
        toast(`${result.alreadyConfigured} items were already configured.`);
      }

      setSelectedItems([]);

      fetchItems();
    } catch (error) {
      console.error(error);

      toast.error(
        error.response?.data?.message || "Failed to generate configurations.",
      );
    } finally {
      setGenerating(false);
    }
  };

  /* =================================
     RESET FILTERS
  ================================= */

  const resetFilters = () => {
    setSearch("");
    setGroupId(null);
    setCategoryId(null);
    setItemType(null);
    setProcurementMode(null);

    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));

    setSelectedItems([]);
  };

  /* =================================
     ITEM DISPLAY HELPERS
  ================================= */

  const getGroupName = (item) => {
    return item.groupId?.name || "-";
  };

  const getCategoryName = (item) => {
    return item.categoryId?.name || "-";
  };

  const getTypeLabel = (type) => {
    return type?.replaceAll("_", " ") || "-";
  };

  const getProcurementLabel = (mode) => {
    return mode?.replaceAll("_", " ") || "STORE STOCK";
  };

  /* =================================
     UI
  ================================= */

  return (
    <div className="p-4 space-y-5">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <button
            onClick={() => navigate(-1)}
            className="text-sm text-green-700 hover:underline mb-2"
          >
            ← Back to Dashboard
          </button>

          <h2 className="text-xl font-semibold text-gray-800">
            Configure New Items
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Select Item Master records to configure for this warehouse.
          </p>
        </div>

        <button
          onClick={handleGenerate}
          disabled={!selectedItems.length || generating}
          className="bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-md text-sm font-medium"
        >
          {generating
            ? "Generating..."
            : `Generate Configuration (${selectedItems.length})`}
        </button>
      </div>

      {/* FILTERS */}
      <div className="bg-white border rounded-lg p-4 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-semibold text-gray-700">Search & Filters</h3>

          <button
            onClick={resetFilters}
            className="text-sm text-green-700 hover:underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Search item name or code..."
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            className="border rounded-md px-3 py-2 text-sm w-full"
          />

          <Select
            placeholder="All Groups"
            options={groupOptions}
            value={groupId}
            onChange={(option) => {
              setGroupId(option);
              setCategoryId(null);
              setPagination((prev) => ({
                ...prev,
                page: 1,
              }));
            }}
            isClearable
          />

          <Select
            placeholder="All Categories"
            options={categoryOptions}
            value={categoryId}
            onChange={(option) => {
              setCategoryId(option);
              setPagination((prev) => ({
                ...prev,
                page: 1,
              }));
            }}
            isClearable
          />

          <Select
            placeholder="All Item Types"
            options={itemTypeOptions}
            value={itemType}
            onChange={(option) => {
              setItemType(option);
              setPagination((prev) => ({
                ...prev,
                page: 1,
              }));
            }}
            isClearable
          />

          <Select
            placeholder="Procurement Mode"
            options={procurementOptions}
            value={procurementMode}
            onChange={(option) => {
              setProcurementMode(option);
              setPagination((prev) => ({
                ...prev,
                page: 1,
              }));
            }}
            isClearable
          />
        </div>
      </div>

      {/* SELECTION SUMMARY */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-sm text-gray-600">
          <span className="font-semibold text-gray-800">
            {pagination.total || 0}
          </span>{" "}
          items available for configuration
          <span className="mx-2">|</span>
          <span className="font-semibold text-green-700">
            {selectedItems.length}
          </span>{" "}
          selected
        </div>

        <div className="text-xs text-gray-500">
          Maximum 500 items per generation.
        </div>
      </div>

      {/* TABLE */}
      <div className="bg-white border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[950px]">
            <thead className="bg-gray-100 text-gray-600">
              <tr>
                <th className="p-3 text-center w-12">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                  />
                </th>

                <th className="p-3 text-left">Item Name</th>

                <th className="p-3 text-left">Item Code</th>

                <th className="p-3 text-left">Group</th>

                <th className="p-3 text-left">Category</th>

                <th className="p-3 text-left">Item Type</th>

                <th className="p-3 text-left">Procurement</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center p-10 text-gray-500">
                    Loading items...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center p-10">
                    <p className="font-medium text-gray-700">
                      No unconfigured items found.
                    </p>

                    <p className="text-xs text-gray-500 mt-1">
                      Try changing your filters or check whether all eligible
                      items are configured.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item._id}
                    className={`border-t hover:bg-gray-50 ${
                      selectedItems.includes(item._id) ? "bg-green-50" : ""
                    }`}
                  >
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedItems.includes(item._id)}
                        onChange={() => toggleItem(item._id)}
                      />
                    </td>

                    <td className="p-3 font-medium text-gray-800">
                      {item.name || "-"}
                    </td>

                    <td className="p-3 text-gray-600">{item.code || "-"}</td>

                    <td className="p-3 text-gray-600">{getGroupName(item)}</td>

                    <td className="p-3 text-gray-600">
                      {getCategoryName(item)}
                    </td>

                    <td className="p-3">
                      <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded text-xs">
                        {getTypeLabel(item.itemType)}
                      </span>
                    </td>

                    <td className="p-3">
                      <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs">
                        {getProcurementLabel(item.procurementMode)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="border-t p-3 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="text-xs text-gray-500">
            Page {pagination.page} of {pagination.totalPages || 1}
          </div>

          <div className="flex items-center gap-3">
            <select
              value={pagination.limit}
              onChange={(e) => {
                setPagination((prev) => ({
                  ...prev,
                  page: 1,
                  limit: Number(e.target.value),
                }));
              }}
              className="border rounded px-2 py-1.5 text-sm"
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
              className="border px-3 py-1.5 rounded text-sm disabled:opacity-40"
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
              className="border px-3 py-1.5 rounded text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM ACTION */}
      {selectedItems.length > 0 && (
        <div className="sticky bottom-3 bg-white border shadow-lg rounded-lg p-3 flex flex-col sm:flex-row justify-between items-center gap-3">
          <p className="text-sm text-gray-700">
            <strong>{selectedItems.length}</strong> items selected
          </p>

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white px-5 py-2 rounded-md text-sm"
          >
            {generating ? "Generating..." : "Generate Configurations"}
          </button>
        </div>
      )}
    </div>
  );
};

export default UnconfiguredWarehouseItems;
