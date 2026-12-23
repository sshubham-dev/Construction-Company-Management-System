import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

export default function PublishWarehouseConfigurations() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [result, setResult] = useState(null);

  const itemIds = location.state?.itemIds || [];

  const fetchItems = async () => {
    try {
      setLoading(true);

      if (!itemIds.length) {
        setItems([]);
        return;
      }

      const res = await axios.get(`${BASE_URL}/${storeId}/items`, {
        params: {
          page: 1,
          limit: 500,
          setupStatus: "PENDING",
        },
      });

      const rows = res.data.data?.data || [];

      const selectedRows = rows.filter((row) =>
        itemIds.includes(String(row.item?._id)),
      );

      setItems(selectedRows);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Unable to load selected configurations",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [storeId]);

  const handlePublish = async () => {
    if (!items.length) {
      return toast.error("No pending configurations selected.");
    }

    try {
      setPublishing(true);

      const res = await axios.patch(`${BASE_URL}/${storeId}/complete`, {
        itemIds: items.map((row) => String(row.item?._id)),
      });

      setResult(res.data.data);
      toast.success("Warehouse configurations published successfully.");
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to publish configurations",
      );
    } finally {
      setPublishing(false);
    }
  };

  const countByType = (type) =>
    items.filter((row) => row.item?.itemType === type).length;

  const countDirect = () =>
    items.filter((row) => row.item?.procurementMode === "DIRECT_PROCUREMENT")
      .length;

  // Every eligible item receives one Stock record.
  const stockItems = items.length;

  // Configuration response contains pricing and openingStock at root level.
  const getOpeningStock = (row) => row.openingStock || {};

  const openingQuantity = (row) => {
    const quantity = Number(getOpeningStock(row).quantity || 0);
    return Number.isFinite(quantity) ? quantity : 0;
  };

  const openingStockTotal = items.reduce(
    (total, row) => total + openingQuantity(row),
    0,
  );

  const getOpeningStatus = (row) => {
    const status = getOpeningStock(row).status;

    if (status === "POSTED") return "Posted";
    if (status === "DRAFT") return "Draft";

    return "Not Set";
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading configurations...
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6">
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
          Review & Publish
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Review selected warehouse configurations and opening stock before
          activating them.
        </p>
      </div>

      {result ? (
        <div className="bg-white border rounded-xl p-6 space-y-5">
          <div className="text-center">
            <div className="text-4xl text-green-600 mb-2">✓</div>

            <h2 className="text-xl font-semibold text-gray-800">
              Configuration Published
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Selected configurations have been processed successfully.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              ["Published", result.published],
              ["Stock Created", result.stockCreated],
              ["Stock Linked", result.stockLinked],
              ["Already Linked", result.stockAlreadyLinked],
              ["Opening Stock Posted", result.openingStockPosted],
              ["Opening Stock Skipped", result.openingStockSkipped],
              ["Direct Procurement", result.directProcurement],
              ["Assets", result.assets],
            ].map(([label, value]) => (
              <div key={label} className="bg-gray-50 rounded-lg p-4">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="text-2xl font-semibold text-gray-800 mt-1">
                  {value ?? 0}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              onClick={() =>
                navigate(
                  `/erp/inventory/warehouse-item-configuration/${storeId}/items`,
                )
              }
              className="px-5 py-2.5 bg-green-700 text-white rounded-lg"
            >
              Go to Configured Items
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm text-gray-500">Selected Items</p>
              <p className="text-2xl font-semibold">{items.length}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm text-gray-500">Stock Records</p>
              <p className="text-2xl font-semibold">{stockItems}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm text-gray-500">Direct Procurement</p>
              <p className="text-2xl font-semibold">{countDirect()}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-sm text-gray-500">Assets</p>
              <p className="text-2xl font-semibold">{countByType("ASSET")}</p>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="text-center py-10 text-gray-500">
              No selected pending configurations found.
              <p className="text-sm mt-1">
                Return to Configured Items and select pending items to publish.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-medium text-green-800">
                      Opening Stock Summary
                    </p>
                    <p className="text-sm text-green-700 mt-1">
                      Saved opening quantities will be posted when you publish.
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm text-green-700">
                      Total Opening Quantity
                    </p>
                    <p className="text-xl font-semibold text-green-800">
                      {openingStockTotal}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="p-3 text-left">Item</th>
                      <th className="p-3 text-left">Code</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Procurement</th>
                      <th className="p-3 text-right">Purchase Rate</th>
                      <th className="p-3 text-right">Issue Rate</th>
                      <th className="p-3 text-right">Opening Qty</th>
                      <th className="p-3 text-center">Opening Status</th>
                      <th className="p-3 text-center">Stock Record</th>
                    </tr>
                  </thead>

                  <tbody>
                    {items.map((row) => {
                      const item = row.item || {};
                      const opening = getOpeningStock(row);
                      const quantity = openingQuantity(row);

                      return (
                        <tr key={item._id} className="border-t">
                          <td className="p-3 font-medium">
                            {item.name || "-"}
                          </td>

                          <td className="p-3">{item.code || "-"}</td>

                          <td className="p-3">{item.itemType || "-"}</td>

                          <td className="p-3">
                            {item.procurementMode || "STORE_STOCK"}
                          </td>

                          <td className="p-3 text-right">
                            ₹{row.pricing?.defaultPurchaseRate ?? 0}
                          </td>

                          <td className="p-3 text-right">
                            ₹{row.pricing?.issueRate ?? 0}
                          </td>

                          <td className="p-3 text-right font-medium">
                            {quantity}
                          </td>

                          <td className="p-3 text-center">
                            <span
                              className={
                                opening.status === "POSTED"
                                  ? "text-green-700 font-medium"
                                  : opening.status === "DRAFT"
                                    ? "text-amber-600 font-medium"
                                    : "text-gray-500"
                              }
                            >
                              {getOpeningStatus(row)}
                            </span>
                          </td>

                          <td className="p-3 text-center">
                            <span className="text-green-700 font-medium">
                              Yes
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">
                Publishing activates these configurations and creates or links
                one Stock record for every eligible item, including Assets and
                Direct Procurement items. Configured opening stock quantities
                are also posted during publishing.
              </div>

              <div className="flex justify-end gap-3 border-t pt-5">
                <button
                  onClick={() => navigate(-1)}
                  disabled={publishing}
                  className="px-5 py-2.5 border rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  onClick={handlePublish}
                  disabled={publishing}
                  className="px-6 py-2.5 bg-green-700 text-white rounded-lg disabled:opacity-50"
                >
                  {publishing ? "Publishing..." : "Confirm & Publish"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
