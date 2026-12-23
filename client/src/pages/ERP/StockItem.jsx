import React, { useState, useMemo, useEffect } from "react";
import Header from "../../components/Header";
import { FaFilter } from "react-icons/fa";
import { IoIosAddCircle } from "react-icons/io";
import { GrLinkNext, GrLinkPrevious } from "react-icons/gr";
import { MdDeleteForever } from "react-icons/md";
import { FaEdit } from "react-icons/fa";
import axios from "axios";
import toast from "react-hot-toast";
import Modal from "../../components/Modal";
import CreateStockItem from "./Components/CreateStockItem";
import Select from "react-select";

const StockItem = () => {
  const [items, setItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState({
    groupId: "",
    categoryId: "",
    stockStatus: "",
  });

  const [drawer, setDrawer] = useState(false);
  const [editId, setEditId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  /* =========================
     FETCH DATA
  ========================== */
  const fetchData = async () => {
    try {
      const [itemRes, groupRes, catRes] = await Promise.all([
        axios.get("/api/v1/stock-item"),
        axios.get("/api/v1/stock-group"),
        axios.get("/api/v1/stock-category"),
      ]);
      console.log(itemRes.data.data);

      setItems(Array.isArray(itemRes.data.data) ? itemRes.data.data : []);
      setGroups(groupRes.data.data || []);
      setCategories(catRes.data.data || []);
    } catch {
      // toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  /* =========================
     STOCK CALCULATION
  ========================== */
  const getTotalStock = (item) => {
    return item.stocks?.reduce((sum, s) => sum + (s.quantity || 0), 0) || 0;
  };

  const getStockStatus = (qty) => {
    if (qty === 0) return "OUT";
    if (qty < 10) return "LOW";
    return "OK";
  };

  /* =========================
     FILTER
  ========================== */
  const filtered = useMemo(() => {
    return Array.isArray(items)
      ? items.filter((i) => {
          const qty = getTotalStock(i);

          const itemGroupId = String(i.groupId?._id || i.groupId || "");
          const itemCategoryId = String(
            i.categoryId?._id || i.categoryId || "",
          );

          return (
            (i.name || "").toLowerCase().includes(search.toLowerCase()) &&
            (!filter.groupId || itemGroupId === String(filter.groupId)) &&
            (!filter.categoryId ||
              itemCategoryId === String(filter.categoryId)) &&
            (!filter.stockStatus || getStockStatus(qty) === filter.stockStatus)
          );
        })
      : [];
  }, [items, search, filter]);

  const filteredCategories = useMemo(() => {
    if (!filter.groupId) return categories;

    return categories.filter(
      (category) =>
        String(category.groupId?._id || category.groupId || "") ===
        String(filter.groupId),
    );
  }, [categories, filter.groupId]);

  const groupOptions = [
    { value: "", label: "All Groups" },
    ...groups.map((g) => ({
      value: g._id,
      label: g.name,
    })),
  ];
  const categoryOptions = [
    { value: "", label: "All Categories" },
    ...filteredCategories.map((c) => ({
      value: c._id,
      label: c.name,
    })),
  ];

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [search, filter.groupId, filter.categoryId, filter.stockStatus]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  const currentPage = Math.min(page, totalPages);

  const paginatedFiltered = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filtered.slice(startIndex, startIndex + pageSize);
  }, [filtered, currentPage, pageSize]);

  const startItem =
    filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;

  const endItem = Math.min(currentPage * pageSize, filtered.length);

  /* =========================
     DELETE
  ========================== */
  const handleDelete = async (id) => {
    if (!confirm("Delete item?")) return;

    await axios.delete(`/api/v1/stock-item/${id}`);
    fetchData();
  };

  /* =========================
     UI
  ========================== */
  return (
    <div className="p-2 space-y-4">
      {/* HEADER */}
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Stock Items</h2>

        <button
          onClick={() => {
            setDrawer(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          + Create Item
        </button>
      </div>

      {/* FILTERS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 flex-wrap">
        <input
          placeholder="Search item..."
          className="border p-2 rounded col-span-2"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <Select
          label="Group"
          options={groupOptions}
          value={
            groupOptions.find((option) => option.value === filter.groupId) ||
            groupOptions[0]
          }
          onChange={(selected) =>
            setFilter((p) => ({
              ...p,
              groupId: selected?.value || "",
              categoryId: "",
            }))
          }
          placeholder="Select Group"
        />

        <Select
          label="Category"
          isDisabled={!filter.groupId}
          options={categoryOptions}
          value={
            categoryOptions.find(
              (option) => option.value === filter.categoryId,
            ) || categoryOptions[0]
          }
          onChange={(selected) =>
            setFilter((p) => ({
              ...p,
              categoryId: selected?.value || "",
            }))
          }
          placeholder="All Categories"
        />

        {/* <select
          onChange={(e) =>
            setFilter((p) => ({ ...p, stockStatus: e.target.value }))
          }
          className="border p-2 rounded"
        >
          <option value="">Stock Status</option>
          <option value="OK">In Stock</option>
          <option value="LOW">Low</option>
          <option value="OUT">Out</option>
        </select> */}
      </div>

      {/* TABLE */}

      <div>
        {/* Desktop Table */}
        <div className="hidden lg:block border rounded bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="p-3 text-left">Item</th>
                <th className="p-3 text-left">Group</th>
                <th className="p-3 text-left">Category</th>
                <th className="p-3 text-left">Code</th>
                <th className="p-3 text-left">Unit</th>
                <th className="p-3 text-left">Purchase</th>
                <th className="p-3 text-right">Minimum</th>
                <th className="p-3 text-right">Maximum</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="p-4 text-center">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="8" className="p-4 text-center text-gray-500">
                    No items found
                  </td>
                </tr>
              ) : (
                paginatedFiltered.map((i) => (
                  <tr key={i._id} className="border-t hover:bg-gray-50">
                    <td className="p-3 font-medium">{i.name}</td>
                    <td className="p-3">{i.groupId?.name}</td>
                    <td className="p-3">{i.categoryId?.name}</td>
                    <td className="p-3">{i?.code}</td>
                    <td className="p-3">{i.unit}</td>
                    <td className="p-3">₹ {i.defaultPurchaseRate}</td>
                    <td className="p-3 text-right">{i.minimumLevel}</td>
                    <td className="p-3 text-right">{i.maximumLevel}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => {
                          setEditId(i._id);
                          setDrawer(true);
                        }}
                        className="text-blue-600 mr-3"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(i._id)}
                        className="text-red-600"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden space-y-3">
          {loading ? (
            <div className="p-6 text-center text-gray-500 bg-white border rounded">
              Loading...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-center text-gray-500 bg-white border rounded">
              No items found
            </div>
          ) : (
            paginatedFiltered.map((i) => (
              <div
                key={i._id}
                className="bg-white border rounded-lg p-3 shadow-sm"
              >
                {/* Item Header */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900 break-words">
                      {i.name} 
                    </h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {i.groupId?.name || "-"} / {i.categoryId?.name || "-"}
                    </p>
                    <p className="text-md text-gray-900 mt-1">
                     {i.unit}
                    </p>
                  </div>
                  <span className="text-xs bg-gray-100 px-2 py-1 rounded shrink-0">
                    {i.code || "-"}
                  </span>
                </div>

                {/* Item Details */}
                <div className="grid grid-cols-2 gap-3 border-t pt-3">
                  <div>
                    <p className="text-xs text-gray-500">Purchase Rate</p>
                    <p className="font-medium text-sm">
                      ₹ {i.defaultPurchaseRate}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Minimum Level</p>
                    <p className="font-medium text-sm">{i.minimumLevel}</p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Maximum Level</p>
                    <p className="font-medium text-sm">{i.maximumLevel}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-4 border-t mt-3 pt-3">
                  <button
                    onClick={() => {
                      setEditId(i._id);
                      setDrawer(true);
                    }}
                    className="text-sm font-medium text-blue-600"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => handleDelete(i._id)}
                    className="text-sm font-medium text-red-600"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Navigation */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 mt-4 p-3 bg-white border rounded-lg">
          {/* Results Info */}
          <div className="text-sm text-gray-600">
            Showing{" "}
            <span className="font-medium">
              {startItem}-{endItem}
            </span>{" "}
            of <span className="font-medium">{filtered.length}</span> items
          </div>

          {/* Page Size */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-600">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="border rounded px-2 py-1.5 bg-white"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border rounded text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              Previous
            </button>

            <span className="text-sm whitespace-nowrap">
              {currentPage} / {totalPages}
            </span>

            <button
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 border rounded text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* DRAWER */}
      {drawer && (
        <Modal
          onClose={() => {
            setDrawer(false);
            fetchData();
          }}
          isOpen={drawer}
        >
          <CreateStockItem
            editId={editId}
            onClose={() => {
              setDrawer(false);
              fetchData();
            }}
          />
        </Modal>
      )}
    </div>
  );
};

export default StockItem;
