
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

const initialForm = {
  defaultPurchaseRate: "",
  issueRate: "",
  marginType: "FIXED",
  marginValue: "",
  minimumLevel: "",
  maximumLevel: "",
  reorderLevel: "",
  reorderQuantity: "",
};

export default function BulkWarehouseItemConfiguration() {
  const { storeId } = useParams();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const fetchItems = async () => {
    try {
      setLoading(true);

      const res = await axios.get(`${BASE_URL}/${storeId}/items`, {
        params: {
          page: 1,
          limit: 500,
          setupStatus: "PENDING",
          search,
        },
      });
      console.log("Fetched items:", res.data.data?.data);
      setItems(res.data.data?.data || []);
      setSelected([]);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to load items"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [storeId, search]);

  const eligibleItems = useMemo(() => {
    return items.filter((row) => {
      const item = row.item || {};
      return (
        item.itemType !== "ASSET" &&
        item.procurementMode !== "DIRECT_PROCUREMENT"
      );
    });
  }, [items]);

  const selectedItems = eligibleItems.filter((row) =>
    selected.includes(String(row.item?._id))
  );

  const allSelected =
    eligibleItems.length > 0 &&
    eligibleItems.every((row) =>
      selected.includes(String(row.item?._id))
    );

  const toggleItem = (id) => {
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((value) => value !== id)
        : [...prev, id]
    );
  };

  const toggleAll = () => {
    setSelected(
      allSelected
        ? []
        : eligibleItems.map((row) => String(row.item._id))
    );
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleUpdate = async (e) => {
    e.preventDefault();

    if (!selected.length) {
      return toast.error("Select at least one item.");
    }

    const pricing = {};
    const stockSettings = {};

    const pricingFields = [
      "defaultPurchaseRate",
      "issueRate",
      "marginValue",
    ];

    const stockFields = [
      "minimumLevel",
      "maximumLevel",
      "reorderLevel",
      "reorderQuantity",
    ];

    for (const field of pricingFields) {
      if (form[field] !== "") {
        const value = Number(form[field]);

        if (!Number.isFinite(value) || value < 0) {
          return toast.error(`Invalid ${field}.`);
        }

        pricing[field] = value;
      }
    }

    for (const field of stockFields) {
      if (form[field] !== "") {
        const value = Number(form[field]);

        if (!Number.isFinite(value) || value < 0) {
          return toast.error(`Invalid ${field}.`);
        }

        stockSettings[field] = value;
      }
    }

    if (form.marginValue !== "") {
      pricing.marginType = form.marginType;
    }

    if (
      pricing.marginType === "PERCENTAGE" &&
      pricing.marginValue > 100
    ) {
      return toast.error("Margin percentage cannot exceed 100.");
    }

    const minimum =
      stockSettings.minimumLevel ??
      Math.min(...selectedItems.map(
        (row) => row.config?.stockSettings?.minimumLevel ?? 0
      ));

    const maximum =
      stockSettings.maximumLevel ??
      Math.max(...selectedItems.map(
        (row) => row.config?.stockSettings?.maximumLevel ?? 0
      ));

    const reorder =
      stockSettings.reorderLevel ??
      Math.max(...selectedItems.map(
        (row) => row.config?.stockSettings?.reorderLevel ?? 0
      ));

    if (maximum > 0 && minimum > maximum) {
      return toast.error("Minimum stock cannot exceed maximum.");
    }

    if (maximum > 0 && reorder > maximum) {
      return toast.error("Reorder level cannot exceed maximum.");
    }

    if (
      !Object.keys(pricing).length &&
      !Object.keys(stockSettings).length
    ) {
      return toast.error("Enter at least one value to update.");
    }

    try {
      setSaving(true);

      const res = await axios.patch(
        `${BASE_URL}/${storeId}/bulk`,
        {
          itemIds: selected,
          ...(Object.keys(pricing).length && { pricing }),
          ...(Object.keys(stockSettings).length && { stockSettings }),
        }
      );

      toast.success(
        res.data.message || "Bulk configuration updated."
      );

      setForm(initialForm);
      setSelected([]);
      fetchItems();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        "Bulk update failed."
      );
    } finally {
      setSaving(false);
    }
  };

  const NumberField = ({ label, name }) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <input
        type="number"
        min="0"
        step="any"
        value={form[name]}
        onChange={(e) => handleChange(name, e.target.value)}
        placeholder="Leave blank to keep unchanged"
        className="w-full border rounded-lg px-3 py-2.5 outline-none
          focus:border-green-600"
      />
    </div>
  );

  return (
    <div className="p-4 space-y-6">
      <div>
        <button
          onClick={() =>
            navigate(
              `/erp/inventory/warehouse-item-configuration/${storeId}/items`
            )
          }
          className="text-sm text-green-700 mb-2"
        >
          ← Back to Configured Items
        </button>

        <h1 className="text-2xl font-semibold text-gray-800">
          Bulk Configuration Update
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Select pending items and apply common warehouse settings.
        </p>
      </div>

      {/* Item Selection */}
      <div className="bg-white border rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-800">
            Select Items
          </h2>

          <span className="text-sm text-gray-500">
            {selected.length} selected
          </span>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search item name or code..."
          className="w-full md:w-80 border rounded-lg px-3 py-2.5"
        />

        {loading ? (
          <p className="text-center py-8 text-gray-500">
            Loading items...
          </p>
        ) : eligibleItems.length === 0 ? (
          <p className="text-center py-8 text-gray-500">
            No eligible pending items found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3 text-left">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="p-3 text-left">Item</th>
                  <th className="p-3 text-left">Code</th>
                  <th className="p-3 text-left">Group</th>
                  <th className="p-3 text-left">Purchase Rate</th>
                </tr>
              </thead>

              <tbody>
                {eligibleItems.map((row) => {
                  const item = row.item || {};
                  const id = String(item._id);

                  return (
                    <tr key={id} className="border-t hover:bg-gray-50">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selected.includes(id)}
                          onChange={() => toggleItem(id)}
                        />
                      </td>

                      <td className="p-3 font-medium">
                        {item.name || "-"}
                      </td>

                      <td className="p-3">
                        {item.code || "-"}
                      </td>

                      <td className="p-3">
                        {row.group?.name || "-"}
                      </td>

                      <td className="p-3">
                        ₹{row.config?.pricing?.defaultPurchaseRate ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk Settings */}
      <form
        onSubmit={handleUpdate}
        className="bg-white border rounded-xl p-5 space-y-6"
      >
        <div>
          <h2 className="font-semibold text-gray-800">
            Apply Configuration
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Only filled fields will be updated. Blank fields remain unchanged.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-3">
            Pricing
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <NumberField
              label="Default Purchase Rate"
              name="defaultPurchaseRate"
            />

            <NumberField
              label="Issue Rate"
              name="issueRate"
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Margin Type
              </label>
              <select
                value={form.marginType}
                onChange={(e) =>
                  handleChange("marginType", e.target.value)
                }
                className="w-full border rounded-lg px-3 py-2.5"
              >
                <option value="FIXED">Fixed Amount</option>
                <option value="PERCENTAGE">Percentage</option>
              </select>
            </div>

            <NumberField
              label="Margin Value"
              name="marginValue"
            />
          </div>
        </div>

        <div className="border-t pt-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">
            Stock Settings
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <NumberField
              label="Minimum Level"
              name="minimumLevel"
            />

            <NumberField
              label="Maximum Level"
              name="maximumLevel"
            />

            <NumberField
              label="Reorder Level"
              name="reorderLevel"
            />

            <NumberField
              label="Reorder Quantity"
              name="reorderQuantity"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t pt-5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-5 py-2.5 border rounded-lg"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving || !selected.length}
            className="px-6 py-2.5 rounded-lg bg-green-700
              text-white font-medium disabled:opacity-50"
          >
            {saving ? "Updating..." : `Update ${selected.length} Items`}
          </button>
        </div>
      </form>
    </div>
  );
}
