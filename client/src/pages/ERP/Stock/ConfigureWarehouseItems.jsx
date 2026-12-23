import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

const emptyForm = {
  defaultPurchaseRate: "",
  openingQuantity: "0",
  marginType: "FIXED",
  marginValue: "",
  minimumLevel: "",
  maximumLevel: "",
  reorderLevel: "",
  reorderQuantity: "",
};

const calculateIssueRate = (purchaseRate, marginType, marginValue) => {
  const purchase = Number(purchaseRate) || 0;
  const margin = Number(marginValue) || 0;

  const marginAmount =
    marginType === "PERCENTAGE" ? (purchase * margin) / 100 : margin;

  return Number((purchase + marginAmount).toFixed(2));
};

export default function ConfigureWarehouseItems() {
  const { storeId } = useParams();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [forms, setForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const getItem = (row) => row.item || row.itemId || {};
  const getId = (row) => String(getItem(row)._id || "");

  const makeForm = (row) => ({
    ...emptyForm,
    defaultPurchaseRate: row.pricing?.defaultPurchaseRate ?? "",
    openingQuantity: row.openingStock?.quantity ?? 0,
    marginType: row.pricing?.marginType || "FIXED",
    marginValue: row.pricing?.marginValue ?? "",
    minimumLevel: row.stockSettings?.minimumLevel ?? "",
    maximumLevel: row.stockSettings?.maximumLevel ?? "",
    reorderLevel: row.stockSettings?.reorderLevel ?? "",
    reorderQuantity: row.stockSettings?.reorderQuantity ?? "",
  });

  /* =================================
     FETCH PENDING AND DRAFT ITEMS
  ================================= */

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);

      const [pendingRes, draftRes] = await Promise.all([
        axios.get(`${BASE_URL}/${storeId}/items`, {
          params: {
            setupStatus: "PENDING",
            page: 1,
            limit: 500,
          },
        }),
        axios.get(`${BASE_URL}/${storeId}/items`, {
          params: {
            setupStatus: "DRAFT",
            page: 1,
            limit: 500,
          },
        }),
      ]);

      const pending = pendingRes.data.data?.data || [];
      const drafts = draftRes.data.data?.data || [];

      const combined = [
        ...pending,
        ...drafts.filter(
          (draft) =>
            !pending.some((row) => String(row._id) === String(draft._id)),
        ),
      ];

      setItems(combined);

      setForms((previous) => {
        const next = { ...previous };

        combined.forEach((row) => {
          const id = getId(row);

          // Keep unsaved user edits when refreshing.
          if (!next[id]) {
            next[id] = makeForm(row);
          }
        });

        return next;
      });
    } catch (error) {
      console.error(error);

      toast.error(
        error.response?.data?.message || "Unable to load warehouse items.",
      );
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  /* =================================
     FORM HANDLERS
  ================================= */

  const updateField = (itemId, field, value) => {
    setForms((previous) => ({
      ...previous,
      [itemId]: {
        ...previous[itemId],
        [field]: value,
      },
    }));
  };

  const isSpecialItem = (item) =>
    item.itemType === "ASSET" || item.procurementMode === "DIRECT_PROCUREMENT";

  /* =================================
     VALIDATION
  ================================= */

  const validateForm = (form) => {
    const numericFields = [
      "defaultPurchaseRate",
      "openingQuantity",
      "marginValue",
      "minimumLevel",
      "maximumLevel",
      "reorderLevel",
      "reorderQuantity",
    ];

    for (const field of numericFields) {
      const value = Number(form[field] || 0);

      if (!Number.isFinite(value) || value < 0) {
        toast.error(`${field} must be zero or greater.`);
        return false;
      }
    }

    if (
      Number(form.maximumLevel || 0) > 0 &&
      Number(form.minimumLevel || 0) > Number(form.maximumLevel || 0)
    ) {
      toast.error("Minimum level cannot exceed maximum level.");
      return false;
    }

    if (
      Number(form.maximumLevel || 0) > 0 &&
      Number(form.reorderLevel || 0) > Number(form.maximumLevel || 0)
    ) {
      toast.error("Reorder level cannot exceed maximum level.");
      return false;
    }

    if (
      form.marginType === "PERCENTAGE" &&
      Number(form.marginValue || 0) > 100
    ) {
      toast.error("Percentage margin cannot exceed 100.");
      return false;
    }

    return true;
  };

  /* =================================
     SAVE INDIVIDUAL ITEM
  ================================= */

  const saveItem = async (row) => {
    const itemId = getId(row);
    const form = forms[itemId];

    if (!itemId || !form) return;
    if (!validateForm(form)) return;

    const special = isSpecialItem(getItem(row));

    const payload = {
      pricing: {
        defaultPurchaseRate: Number(form.defaultPurchaseRate || 0),
      },

      openingStock: {
        quantity: Number(form.openingQuantity || 0),
      },
    };

    if (!special) {
      // Issue Rate is intentionally NOT sent.
      // Backend calculates it using purchase rate and margin.
      payload.pricing.marginType = form.marginType;
      payload.pricing.marginValue = Number(form.marginValue || 0);

      payload.stockSettings = {
        minimumLevel: Number(form.minimumLevel || 0),
        maximumLevel: Number(form.maximumLevel || 0),
        reorderLevel: Number(form.reorderLevel || 0),
        reorderQuantity: Number(form.reorderQuantity || 0),
      };
    }

    try {
      setSavingId(itemId);

      await axios.patch(`${BASE_URL}/${storeId}/items/${itemId}`, payload);

      toast.success("Item configuration saved as Draft.");

      setExpandedId(null);
      await fetchItems();
    } catch (error) {
      console.error(error);

      toast.error(
        error.response?.data?.message || "Unable to save item configuration.",
      );
    } finally {
      setSavingId(null);
    }
  };

  /* =================================
     PUBLISH ALL DRAFTS
  ================================= */

  const publishDrafts = async () => {
    const draftIds = items
      .filter((row) => row.setupStatus === "DRAFT")
      .map(getId)
      .filter(Boolean);

    if (!draftIds.length) {
      toast.error("There are no saved Draft items to publish.");
      return;
    }

    if (
      !window.confirm(
        `Publish all ${draftIds.length} saved Draft configurations?`,
      )
    ) {
      return;
    }

    try {
      setPublishing(true);

      const response = await axios.patch(`${BASE_URL}/${storeId}/complete`, {
        itemIds: draftIds,
      });

      toast.success(
        `${response.data.data?.published || draftIds.length} configurations published.`,
      );

      await fetchItems();
    } catch (error) {
      console.error(error);

      toast.error(
        error.response?.data?.message ||
          "Unable to publish Draft configurations.",
      );
    } finally {
      setPublishing(false);
    }
  };

  /* =================================
     FILTER ITEMS
  ================================= */

  const filteredItems = useMemo(() => {
    return items.filter((row) => {
      const item = getItem(row);
      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        item.name?.toLowerCase().includes(query) ||
        item.code?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" || row.setupStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [items, search, statusFilter]);

  const draftCount = items.filter((row) => row.setupStatus === "DRAFT").length;

  const pendingCount = items.filter(
    (row) => row.setupStatus === "PENDING",
  ).length;

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading warehouse items...
      </div>
    );
  }

  /* =================================
     UI
  ================================= */

  return (
    <div className="p-3 sm:p-5 space-y-5">
      {/* HEADER */}

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <button
            onClick={() =>
              navigate(`/erp/inventory/warehouse-item-configuration/${storeId}`)
            }
            className="text-sm text-green-700 mb-2"
          >
            ← Back to Warehouse Configuration
          </button>

          <h2 className="text-xl font-semibold text-gray-800">
            Configure Warehouse Items
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Configure and save each item individually.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              navigate(
                `/erp/inventory/warehouse-item-configuration/${storeId}/unconfigured`,
              )
            }
            className="px-4 py-2.5 bg-green-700 hover:bg-green-800 text-white rounded-lg text-sm font-medium"
          >
            + Configure New Items
          </button>
          <button
            onClick={publishDrafts}
            disabled={publishing || draftCount === 0}
            className="bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white rounded-lg px-5 py-2.5 text-sm font-medium"
          >
            {publishing
              ? "Publishing..."
              : `Publish All Drafts (${draftCount})`}
          </button>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <SummaryCard label="Total Items" value={items.length} />

        <SummaryCard label="Pending" value={pendingCount} />

        <SummaryCard label="Draft" value={draftCount} />
      </div>

      {/* SEARCH AND FILTER */}

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search item name or code..."
          className="border rounded-lg px-3 py-2.5 text-sm w-full"
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="border rounded-lg px-3 py-2.5 text-sm sm:w-48"
        >
          <option value="ALL">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="DRAFT">Draft</option>
          <option value="DRAFT">Draft</option>
        </select>
      </div>

      {/* ITEM LIST */}

      <div className="space-y-3">
        {filteredItems.map((row) => {
          const item = getItem(row);
          const itemId = getId(row);
          const form = forms[itemId] || makeForm(row);

          const expanded = expandedId === itemId;
          const special = isSpecialItem(item);

          const openingPosted = row.openingStock?.status === "POSTED";

          const calculatedIssueRate = calculateIssueRate(
            form.defaultPurchaseRate,
            form.marginType,
            form.marginValue,
          );

          return (
            <div
              key={itemId}
              className="bg-white border border-gray-200 rounded-xl overflow-hidden"
            >
              {/* ITEM HEADER */}

              <div className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-gray-800">{item.name}</h3>

                  <p className="text-xs text-gray-500 mt-1">
                    {item.code || "No item code"}
                  </p>

                  <p className="text-xs text-gray-500 mt-1">
                    {item.itemType} · {item.procurementMode || "STORE_STOCK"}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <StatusBadge status={row.setupStatus} />

                  <button
                    onClick={() => setExpandedId(expanded ? null : itemId)}
                    className="border border-green-700 text-green-700 rounded-lg px-4 py-2 text-sm font-medium"
                  >
                    {expanded ? "Close" : "Configure"}
                  </button>
                </div>
              </div>

              {/* CONFIGURATION FORM */}

              {expanded && (
                <div className="border-t bg-gray-50 p-3 sm:p-5 space-y-5">
                  <div>
                    <h4 className="font-semibold text-gray-800">
                      {item.name} — Configuration
                    </h4>

                    <p className="text-xs text-gray-500 mt-1">
                      Changes apply only to this item.
                    </p>
                  </div>

                  {/* PURCHASE AND OPENING STOCK */}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field
                      label="Default Purchase Rate"
                      value={form.defaultPurchaseRate}
                      onChange={(value) =>
                        updateField(itemId, "defaultPurchaseRate", value)
                      }
                    />

                    <Field
                      label="Opening Stock Quantity"
                      value={form.openingQuantity}
                      disabled={openingPosted}
                      onChange={(value) =>
                        updateField(itemId, "openingQuantity", value)
                      }
                    />
                  </div>

                  {openingPosted && (
                    <p className="text-xs text-amber-700">
                      Opening stock is already posted and cannot be edited.
                    </p>
                  )}

                  {/* ISSUE PRICING */}

                  {!special && (
                    <>
                      <div className="border-t pt-4 space-y-3">
                        <h5 className="font-semibold text-sm text-gray-800">
                          Issue Pricing
                        </h5>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          {/* CALCULATED ISSUE RATE */}

                          <div>
                            <label className="text-xs text-gray-600">
                              Calculated Issue Rate
                            </label>

                            <div className="border rounded-lg p-2.5 w-full mt-1 text-sm bg-green-50 font-semibold text-green-700">
                              ₹{" "}
                              {calculatedIssueRate.toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </div>

                            <p className="text-xs text-gray-500 mt-1">
                              Purchase Rate + Margin
                            </p>
                          </div>

                          {/* MARGIN TYPE */}

                          <div>
                            <label className="text-xs text-gray-600">
                              Margin Type
                            </label>

                            <select
                              value={form.marginType}
                              onChange={(event) =>
                                updateField(
                                  itemId,
                                  "marginType",
                                  event.target.value,
                                )
                              }
                              className="border rounded-lg p-2.5 w-full mt-1 text-sm bg-white"
                            >
                              <option value="FIXED">Fixed Amount</option>

                              <option value="PERCENTAGE">Percentage</option>
                            </select>
                          </div>

                          {/* MARGIN VALUE */}

                          <Field
                            label="Margin Value"
                            value={form.marginValue}
                            onChange={(value) =>
                              updateField(itemId, "marginValue", value)
                            }
                          />
                        </div>
                      </div>

                      {/* STOCK CONTROL */}

                      <div className="border-t pt-4 space-y-3">
                        <h5 className="font-semibold text-sm text-gray-800">
                          Stock Control
                        </h5>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          {[
                            ["Minimum Level", "minimumLevel"],
                            ["Maximum Level", "maximumLevel"],
                            ["Reorder Level", "reorderLevel"],
                            ["Reorder Quantity", "reorderQuantity"],
                          ].map(([label, field]) => (
                            <Field
                              key={field}
                              label={label}
                              value={form[field]}
                              onChange={(value) =>
                                updateField(itemId, field, value)
                              }
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {special && (
                    <p className="text-xs text-gray-500 border-t pt-3">
                      Issue margin and reorder controls are not applicable to
                      this item. Its stock and opening quantity are still
                      maintained.
                    </p>
                  )}

                  {/* SAVE */}

                  <div className="border-t pt-4 flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      onClick={() => setExpandedId(null)}
                      className="border rounded-lg px-5 py-2.5 text-sm"
                    >
                      Cancel
                    </button>

                    <button
                      onClick={() => saveItem(row)}
                      disabled={savingId === itemId}
                      className="bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white rounded-lg px-5 py-2.5 text-sm font-medium"
                    >
                      {savingId === itemId ? "Saving..." : "Save Draft"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="bg-white border rounded-xl p-8 text-center text-sm text-gray-500">
            No items found for this filter.
          </div>
        )}
      </div>
    </div>
  );
}

/* =================================
   FIELD COMPONENT
================================= */

function Field({ label, value, onChange, disabled = false }) {
  return (
    <div>
      <label className="text-xs text-gray-600">{label}</label>

      <input
        type="number"
        min="0"
        step="any"
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="border rounded-lg p-2.5 w-full mt-1 text-sm bg-white disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>
  );
}

/* =================================
   SUMMARY CARD
================================= */

function SummaryCard({ label, value }) {
  return (
    <div className="bg-white border rounded-xl p-3 sm:p-4">
      <p className="text-xs text-gray-500">{label}</p>

      <p className="text-xl font-semibold text-gray-800 mt-1">{value}</p>
    </div>
  );
}

/* =================================
   STATUS BADGE
================================= */

function StatusBadge({ status }) {
  const styles = {
    PENDING: "bg-gray-100 text-gray-700",
    DRAFT: "bg-amber-100 text-amber-800",
    ACTIVE: "bg-green-100 text-green-800",
  };

  const label = {
    PENDING: "Pending",
    DRAFT: "Draft",
    ACTIVE: "Active",
  };

  return (
    <span
      className={`text-xs px-2.5 py-1 rounded-full font-medium ${
        styles[status] || styles.PENDING
      }`}
    >
      {label[status] || status || "Pending"}
    </span>
  );
}
