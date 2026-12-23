import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

const initialForm = {
  defaultPurchaseRate: 0,
  marginType: "FIXED",
  marginValue: 0,
  minimumLevel: 0,
  maximumLevel: 0,
  reorderLevel: 0,
  reorderQuantity: 0,
};

const numberValue = (value) => Number(value || 0);

const calculateIssueRate = (purchaseRate, marginType, marginValue) => {
  const purchase = Number(purchaseRate) || 0;
  const margin = Number(marginValue) || 0;

  const marginAmount =
    marginType === "PERCENTAGE" ? (purchase * margin) / 100 : margin;

  return Number((purchase + marginAmount).toFixed(2));
};

export default function WarehouseItemConfigDetails() {
  const { storeId, itemId } = useParams();
  const navigate = useNavigate();

  const [config, setConfig] = useState(null);
  const [item, setItem] = useState({});
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const itemType = item.itemType;
  const procurementMode = item.procurementMode;

  const isSpecialItem =
    itemType === "ASSET" || procurementMode === "DIRECT_PROCUREMENT";

  const calculatedIssueRate = calculateIssueRate(
    form.defaultPurchaseRate,
    form.marginType,
    form.marginValue,
  );

  const fetchConfig = async () => {
    try {
      setLoading(true);

      const res = await axios.get(`${BASE_URL}/${storeId}/items/${itemId}`);

      const data = res.data.data;
      const itemData = data.itemId || data.item || {};

      setConfig(data);
      setItem(itemData);

      setForm({
        defaultPurchaseRate: data.pricing?.defaultPurchaseRate ?? 0,
        marginType: data.pricing?.marginType || "FIXED",
        marginValue: data.pricing?.marginValue ?? 0,
        minimumLevel: data.stockSettings?.minimumLevel ?? 0,
        maximumLevel: data.stockSettings?.maximumLevel ?? 0,
        reorderLevel: data.stockSettings?.reorderLevel ?? 0,
        reorderQuantity: data.stockSettings?.reorderQuantity ?? 0,
      });
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to load item configuration",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, [storeId, itemId]);

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const values = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, numberValue(value)]),
    );

    if (
      Object.values(values).some(
        (value) => !Number.isFinite(value) || value < 0,
      )
    ) {
      return toast.error("Enter valid non-negative values.");
    }

    if (values.maximumLevel > 0 && values.minimumLevel > values.maximumLevel) {
      return toast.error("Minimum stock cannot exceed maximum stock.");
    }

    if (values.maximumLevel > 0 && values.reorderLevel > values.maximumLevel) {
      return toast.error("Reorder level cannot exceed maximum stock.");
    }

    if (values.marginType === "PERCENTAGE" && values.marginValue > 100) {
      return toast.error("Margin percentage cannot exceed 100.");
    }

    const payload = {
      pricing: {
        defaultPurchaseRate: values.defaultPurchaseRate,
        marginType: form.marginType,
        marginValue: values.marginValue,
      },
      stockSettings: {
        minimumLevel: values.minimumLevel,
        maximumLevel: values.maximumLevel,
        reorderLevel: values.reorderLevel,
        reorderQuantity: values.reorderQuantity,
      },
    };

    try {
      setSaving(true);

      await axios.patch(`${BASE_URL}/${storeId}/items/${itemId}`, payload);

      toast.success("Configuration updated successfully.");

      await fetchConfig();
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to update configuration",
      );
    } finally {
      setSaving(false);
    }
  };

  const Field = ({ label, name, disabled = false, type = "number" }) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>

      <input
        type={type}
        min={type === "number" ? "0" : undefined}
        step="any"
        value={form[name]}
        disabled={disabled}
        onChange={(e) => handleChange(name, e.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2.5
          outline-none focus:border-green-600 disabled:bg-gray-100
          disabled:text-gray-500"
      />
    </div>
  );

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading item configuration...
      </div>
    );
  }

  if (!config) {
    return (
      <div className="p-8 text-center text-gray-500">
        Configuration not found.
        <button
          onClick={() => navigate(-1)}
          className="block mx-auto mt-3 text-green-700 font-medium"
        >
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={() =>
              navigate(
                `/erp/inventory/warehouse-item-configuration/${storeId}/items`,
              )
            }
            className="text-sm text-green-700 mb-2"
          >
            ← Back to Configured Items
          </button>

          <h1 className="text-2xl font-semibold text-gray-800">
            Item Configuration
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Manage warehouse-specific pricing and stock levels.
          </p>
        </div>

        <span
          className={`px-3 py-1 rounded-full text-sm font-medium ${
            config.setupStatus === "ACTIVE"
              ? "bg-green-100 text-green-700"
              : "bg-yellow-100 text-yellow-700"
          }`}
        >
          {config.setupStatus || "PENDING"}
        </span>
      </div>

      {/* Item Details */}
      <div className="bg-white border rounded-xl p-5">
        <h2 className="font-semibold text-gray-800 mb-4">Item Details</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-gray-500">Item Name</p>
            <p className="font-medium text-gray-800">{item.name || "-"}</p>
          </div>

          <div>
            <p className="text-xs text-gray-500">Item Code</p>
            <p className="font-medium text-gray-800">{item.code || "-"}</p>
          </div>

          <div>
            <p className="text-xs text-gray-500">Item Type</p>
            <p className="font-medium text-gray-800">{item.itemType || "-"}</p>
          </div>

          <div>
            <p className="text-xs text-gray-500">Procurement Mode</p>
            <p className="font-medium text-gray-800">
              {item.procurementMode || "-"}
            </p>
          </div>
        </div>

        {isSpecialItem && (
          <div className="mt-4 rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-800">
            This item does not use warehouse issue margin or normal stock-level
            settings. You can still maintain its default purchase rate.
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Pricing */}
        <div className="bg-white border rounded-xl p-5">
          <h2 className="font-semibold text-gray-800 mb-1">
            Pricing Configuration
          </h2>

          <p className="text-sm text-gray-500 mb-5">
            Issue Rate is automatically calculated from the purchase rate and
            margin.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Default Purchase Rate" name="defaultPurchaseRate" />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Calculated Issue Rate
              </label>

              <input
                type="number"
                value={isSpecialItem ? 0 : calculatedIssueRate}
                readOnly
                className="w-full rounded-lg border border-green-300
                  bg-green-50 px-3 py-2.5 font-semibold text-green-800"
              />

              <p className="text-xs text-gray-500 mt-1">
                Automatically calculated
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Margin Type
              </label>

              <select
                value={form.marginType}
                disabled={isSpecialItem}
                onChange={(e) => handleChange("marginType", e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5
                  disabled:bg-gray-100"
              >
                <option value="FIXED">Fixed Amount</option>
                <option value="PERCENTAGE">Percentage</option>
              </select>
            </div>

            <Field
              label={
                form.marginType === "PERCENTAGE"
                  ? "Margin (%)"
                  : "Margin Amount"
              }
              name="marginValue"
              disabled={isSpecialItem}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-5 border-t">
            <div>
              <p className="text-xs text-gray-500">Last Purchase Rate</p>
              <p className="font-semibold text-gray-800 mt-1">
                ₹{config.pricing?.lastPurchaseRate ?? 0}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">
                Approved Average Purchase Rate
              </p>
              <p className="font-semibold text-gray-800 mt-1">
                ₹{config.pricing?.approvedAveragePurchaseRate ?? 0}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Last Price Updated</p>
              <p className="font-semibold text-gray-800 mt-1">
                {config.pricing?.lastPriceUpdatedAt
                  ? new Date(
                      config.pricing.lastPriceUpdatedAt,
                    ).toLocaleDateString()
                  : "-"}
              </p>
            </div>
          </div>
        </div>

        {/* Stock Settings */}
        <div className="bg-white border rounded-xl p-5">
          <h2 className="font-semibold text-gray-800 mb-1">Stock Settings</h2>

          <p className="text-sm text-gray-500 mb-5">
            Define minimum, maximum and reorder quantities for this warehouse.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field
              label="Minimum Stock Level"
              name="minimumLevel"
              disabled={isSpecialItem}
            />

            <Field
              label="Maximum Stock Level"
              name="maximumLevel"
              disabled={isSpecialItem}
            />

            <Field
              label="Reorder Level"
              name="reorderLevel"
              disabled={isSpecialItem}
            />

            <Field
              label="Reorder Quantity"
              name="reorderQuantity"
              disabled={isSpecialItem}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-5 py-2.5 border rounded-lg text-gray-700"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-green-700
              text-white font-medium hover:bg-green-800
              disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </form>
    </div>
  );
}
