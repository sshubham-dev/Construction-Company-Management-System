import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import Select from "react-select";
import { useNavigate } from "react-router-dom";

const BASE_URL = "/api/v1/warehouse-item-config";

const WarehouseItemConfiguration = () => {
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const navigate = useNavigate();
  const warehouseId = selectedWarehouse?.value;

  const warehouseOptions = useMemo(
    () =>
      warehouses.map((warehouse) => ({
        value: warehouse._id,
        label: `${warehouse.name} (${warehouse.code || "No Code"})`,
      })),
    [warehouses],
  );

  const fetchDashboard = useCallback(async (storeId) => {
    if (!storeId) return;

    try {
      setDashboardLoading(true);

      const res = await axios.get(`${BASE_URL}/${storeId}/dashboard`);
      console.log("Dashboard Data:", res.data?.data);

      setDashboard(res.data?.data || null);
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch warehouse dashboard.");
      setDashboard(null);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const fetchWarehouses = useCallback(async () => {
    try {
      setLoading(true);

      const res = await axios.get(`${BASE_URL}/warehouses`);
      const list = res.data?.data || [];

      setWarehouses(list);

      if (list.length > 0) {
        const firstWarehouse = {
          value: list[0]._id,
          label: `${list[0].name} (${list[0].code || "No Code"})`,
        };

        setSelectedWarehouse(firstWarehouse);
        await fetchDashboard(firstWarehouse.value);
      } else {
        setSelectedWarehouse(null);
        setDashboard(null);
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch warehouses.");
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    fetchWarehouses();
  }, [fetchWarehouses]);

  const handleWarehouseChange = async (option) => {
    setSelectedWarehouse(option);
    setDashboard(null);

    if (option) {
      await fetchDashboard(option.value);
    }
  };

  const progress = Math.min(
    Math.max(Number(dashboard?.summary?.progress || 0), 0),
    100,
  );

  const goTo = (path) => {
    if (!warehouseId) return;

    navigate(
      `/erp/inventory/warehouse-item-configuration/${warehouseId}/${path}`,
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-800">
            Warehouse Item Configuration
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Manage warehouse-specific item pricing, stock settings and
            configuration status.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
          <div className="w-full sm:w-72">
            <Select
              placeholder="Select Warehouse"
              isLoading={loading}
              isClearable={false}
              isSearchable
              value={selectedWarehouse}
              options={warehouseOptions}
              onChange={handleWarehouseChange}
            />
          </div>

          <button
            type="button"
            disabled={!warehouseId || dashboardLoading}
            onClick={() => fetchDashboard(warehouseId)}
            className="px-4 py-2 text-sm font-medium border border-green-700 text-green-700 rounded-md hover:bg-green-50 disabled:opacity-50"
          >
            {dashboardLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* LOADING WAREHOUSES */}
      {loading && warehouses.length === 0 && (
        <div className="bg-white border rounded-lg p-10 text-center text-gray-500">
          Loading warehouses...
        </div>
      )}

      {/* NO WAREHOUSE */}
      {!loading && warehouses.length === 0 && (
        <div className="bg-white border rounded-lg p-10 text-center">
          <h3 className="font-semibold text-gray-700">No Warehouse Found</h3>

          <p className="text-sm text-gray-500 mt-2">
            Create an active warehouse before configuring inventory items.
          </p>
        </div>
      )}

      {/* DASHBOARD */}
      {warehouseId && (
        <>
          {dashboardLoading && !dashboard ? (
            <div className="bg-white border rounded-lg p-10 text-center text-gray-500">
              Loading dashboard...
            </div>
          ) : dashboard ? (
            <>
              {/* SUMMARY CARDS */}

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <SummaryCard
                  title="Eligible Items"
                  value={dashboard?.summary?.eligibleItems}
                  subtitle="Available for configuration"
                />

                <SummaryCard
                  title="Pending"
                  value={dashboard?.summary?.pending}
                  subtitle="Awaiting configuration"
                  onClick={() => goTo("configure")}
                />

                <SummaryCard
                  title="Draft"
                  value={dashboard?.summary?.draft}
                  subtitle="Saved, awaiting publication"
                />

                <SummaryCard
                  title="Active"
                  value={dashboard?.summary?.active}
                  subtitle="Published configurations"
                />

                <SummaryCard
                  title="Not Configured"
                  value={dashboard?.summary?.unconfigured}
                  subtitle="Not yet generated"
                  onClick={() => goTo("unconfigured")}
                />
              </div>

              {/* PROGRESS */}
              <div className="bg-white border rounded-lg p-5 space-y-4">
                <div className="flex justify-between items-center gap-3">
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Configuration Progress
                    </h3>

                    <p className="text-sm text-gray-500 mt-1">
                      Percentage of eligible items published.
                    </p>
                  </div>

                  <span className="text-lg font-semibold text-green-700">
                    {progress.toFixed(1)}%
                  </span>
                </div>

                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-600 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="flex justify-between text-xs text-gray-500">
                  <span>{dashboard?.summary?.active || 0} Published</span>
                  <span>{dashboard?.summary?.eligibleItems || 0} Eligible</span>
                </div>
              </div>

              {/* MANAGEMENT ACTIONS */}
              <div>
                <h3 className="font-semibold text-gray-800 mb-3">
                  Configuration Management
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ActionCard
                    title="Configure The Pending Items"
                    description="Select items from Item Master and generate warehouse-specific configurations."
                    count={dashboard?.summary?.configuredActive}
                    countLabel="Items available"
                    buttonText="Start Configuration"
                    onClick={() => goTo("configure")}
                  />

                  {/* <ActionCard
                    title="Configure New Items"
                    description="Select items from Item Master and generate warehouse-specific configurations."
                    count={dashboard?.summary?.unconfigured}
                    countLabel="Items available"
                    buttonText="Start Configuration"
                    onClick={() => goTo("unconfigured")}
                  /> */}

                  <ActionCard
                    title="Manage Configured Items"
                    description="View and manage existing configurations, pricing and stock levels."
                    count={dashboard?.summary?.active + dashboard?.summary?.draft}
                    countLabel="Configured items"
                    buttonText="View Configurations"
                    onClick={() => goTo("items")}
                  />
                </div>
              </div>

              {/* CONFIGURATION SUMMARY */}
              {/* <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-white border rounded-lg p-5">
                <InfoItem
                  label="Active"
                  value={dashboard?.summary?.active || 0}
                  color="text-green-700"
                />
                <InfoItem
                  label="Draft"
                  value={dashboard?.summary?.draft || 0}
                  color="text-blue-700"
                />
                <InfoItem
                  label="Pending"
                  value={dashboard?.summary?.pending || 0}
                  color="text-amber-600"
                />
                <InfoItem
                  label="Inactive"
                  value={dashboard?.summary?.inactive || 0}
                  color="text-red-600"
                />
                <InfoItem
                  label="Not Configured"
                  value={dashboard?.summary?.unconfigured || 0}
                  color="text-gray-700"
                />
              </div> */}
            </>
          ) : (
            <div className="bg-white border rounded-lg p-10 text-center">
              <p className="text-gray-600 font-medium">
                Dashboard data is unavailable.
              </p>

              <button
                type="button"
                onClick={() => fetchDashboard(warehouseId)}
                className="mt-3 text-sm text-green-700 font-medium hover:underline"
              >
                Try Again
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const SummaryCard = ({
  title,
  value,
  subtitle,
  color = "text-gray-800",
  onClick,
}) => (
  <div
    onClick={onClick}
    className={`bg-white border rounded-lg p-5 ${
      onClick
        ? "cursor-pointer hover:border-green-500 hover:shadow-sm transition"
        : ""
    }`}
  >
    <p className="text-sm text-gray-500">{title}</p>
    <h3 className={`text-2xl font-semibold mt-2 ${color}`}>{value ?? 0}</h3>
    <p className="text-xs text-gray-400 mt-1">{subtitle}</p>
  </div>
);

const ActionCard = ({
  title,
  description,
  count,
  countLabel,
  buttonText,
  onClick,
}) => (
  <div className="bg-white border rounded-lg p-5 flex flex-col justify-between gap-5">
    <div>
      <h3 className="font-semibold text-gray-800">{title}</h3>
      <p className="text-sm text-gray-500 mt-2">{description}</p>
    </div>

    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xl font-semibold text-gray-800">{count ?? 0}</p>
        <p className="text-xs text-gray-500">{countLabel}</p>
      </div>

      <button
        type="button"
        onClick={onClick}
        className="bg-green-700 hover:bg-green-800 text-white text-sm px-4 py-2 rounded-md"
      >
        {buttonText}
      </button>
    </div>
  </div>
);

const InfoItem = ({ label, value, color, onClick }) => (
  <div
    onClick={onClick}
    className={`${onClick ? "cursor-pointer hover:opacity-75" : ""}`}
  >
    <p className="text-xs text-gray-500">{label}</p>
    <p className={`text-xl font-semibold mt-1 ${color}`}>{value ?? 0}</p>
  </div>
);

export default WarehouseItemConfiguration;
