import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = "/api/v1/warehouse-item-config";

export default function InactiveWarehouseConfigurations() {
  const { storeId } = useParams();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reactivatingId, setReactivatingId] = useState(null);
  const [search, setSearch] = useState("");

  const fetchItems = async () => {
    try {
      setLoading(true);

      const res = await axios.get(`${BASE_URL}/${storeId}/items`, {
        params: {
          page: 1,
          limit: 500,
          isActive: "false",
          search,
        },
      });

      setItems(res.data.data?.data || []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Unable to load inactive configurations",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [storeId, search]);

  const handleReactivate = async (itemId, itemName) => {
    const confirmed = window.confirm(
      `Are you sure you want to reactivate ${itemName}?`,
    );

    if (!confirmed) return;

    try {
      setReactivatingId(itemId);

      await axios.patch(`${BASE_URL}/${storeId}/items/${itemId}/reactivate`);

      toast.success(`${itemName} reactivated successfully.`);

      setItems((prev) =>
        prev.filter((row) => String(row.item?._id) !== String(itemId)),
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to reactivate configuration",
      );
    } finally {
      setReactivatingId(null);
    }
  };

  return (
    <div className="p-4 space-y-6">
      <div>
        <button
          onClick={() =>
            navigate(`/erp/inventory/warehouse-item-configuration/${storeId}/items`)
          }
          className="text-sm text-green-700 mb-2"
        >
          ← Back to Configured Items
        </button>

        <h1 className="text-2xl font-semibold text-gray-800">
          Inactive Configurations
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Review and reactivate previously deactivated warehouse items.
        </p>
      </div>

      <div className="bg-white border rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="font-semibold text-gray-800">Inactive Items</h2>
            <p className="text-sm text-gray-500">
              {items.length} inactive configurations found
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item..."
            className="w-full sm:w-72 border rounded-lg px-3 py-2.5"
          />
        </div>

        {loading ? (
          <div className="text-center py-10 text-gray-500">
            Loading inactive configurations...
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-3xl mb-2">✓</div>
            <h3 className="font-medium text-gray-700">
              No inactive configurations
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              All existing configurations are currently active.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3 text-left">Item</th>
                  <th className="p-3 text-left">Code</th>
                  <th className="p-3 text-left">Item Type</th>
                  <th className="p-3 text-left">Procurement</th>
                  <th className="p-3 text-right">Purchase Rate</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Action</th>
                </tr>
              </thead>

              <tbody>
                {items.map((row) => {
                  const item = row.item || {};
                  const itemId = String(item._id);

                  return (
                    <tr key={itemId} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{item.name || "-"}</td>

                      <td className="p-3">{item.code || "-"}</td>

                      <td className="p-3">{item.itemType || "-"}</td>

                      <td className="p-3">{item.procurementMode || "-"}</td>

                      <td className="p-3 text-right">
                        ₹{row.config?.pricing?.defaultPurchaseRate ?? 0}
                      </td>

                      <td className="p-3 text-center">
                        <span className="px-2 py-1 rounded-full text-xs bg-red-100 text-red-700">
                          Inactive
                        </span>
                      </td>

                      <td className="p-3 text-center">
                        <button
                          onClick={() =>
                            handleReactivate(itemId, item.name || "this item")
                          }
                          disabled={reactivatingId === itemId}
                          className="px-3 py-2 rounded-lg bg-green-700
                            text-white text-xs font-medium
                            disabled:opacity-50"
                        >
                          {reactivatingId === itemId
                            ? "Activating..."
                            : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
