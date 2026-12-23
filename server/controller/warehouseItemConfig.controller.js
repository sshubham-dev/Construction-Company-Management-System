
const service = require("../services/Inventory/warehouseItemConfig.service");

const handle = (fn, successMessage = "Request successful.") =>
    async (req, res) => {
        try {
            const data = await fn(req);

            return res.status(200).json({
                success: true,
                message: successMessage,
                data,
            });
        } catch (error) {
            console.error(
                "Warehouse Item Configuration Error:",
                error
            );

            return res.status(
                error.statusCode || 500
            ).json({
                success: false,
                message: error.message || "Internal server error.",
            });
        }
    };

/* =========================================
   WAREHOUSE LIST
========================================= */

const getWarehouses = handle(
    (req) => service.getWarehouses(req.user),
    "Warehouses fetched successfully."
);

/* =========================================
   DASHBOARD
========================================= */

const getDashboard = handle(
    (req) =>
        service.getDashboard(
            req.params.storeId,
            req.user
        ),
    "Dashboard fetched successfully."
);

/* =========================================
   UNCONFIGURED ITEMS
========================================= */

const getUnconfiguredItems = handle(
    (req) =>
        service.getUnconfiguredItems(
            req.params.storeId,
            req.user,
            req.query
        ),
    "Unconfigured items fetched successfully."
);

/* =========================================
   GENERATE WAREHOUSE CONFIGURATIONS
========================================= */

const generateWarehouseConfigs = handle(
    (req) => {
        if (
            !Array.isArray(req.body?.itemIds) ||
            !req.body.itemIds.length
        ) {
            const error = new Error(
                "Select at least one item to configure."
            );
            error.statusCode = 400;
            throw error;
        }

        return service.generateWarehouseConfigs(
            req.params.storeId,
            req.body.itemIds,
            req.user
        );
    },
    "Warehouse configurations generated successfully."
);

/* =========================================
   WAREHOUSE ITEMS
========================================= */

const getWarehouseItems = handle(
    (req) =>
        service.getWarehouseItems(
            req.params.storeId,
            req.user,
            req.query
        ),
    "Warehouse items fetched successfully."
);

/* =========================================
   SINGLE CONFIGURATION
========================================= */

const getWarehouseItemConfig = handle(
    (req) =>
        service.getWarehouseItemConfig(
            req.params.storeId,
            req.params.itemId,
            req.user
        ),
    "Configuration fetched successfully."
);

/* =========================================
   UPDATE SINGLE CONFIGURATION
========================================= */

const updateWarehouseItemConfig = handle(
    (req) =>
        service.updateWarehouseItemConfig(
            req.params.storeId,
            req.params.itemId,
            req.body,
            req.user
        ),
    "Configuration saved successfully."
);

/* =========================================
   BULK UPDATE
========================================= */

const bulkUpdateWarehouseConfigs = handle(
    (req) =>
        service.bulkUpdateWarehouseConfigs(
            req.params.storeId,
            req.body,
            req.user
        ),
    "Configurations updated successfully."
);

/* =========================================
   PUBLISH CONFIGURATIONS
========================================= */

const completeWarehouseConfigs = handle(
    (req) => {
        if (
            !Array.isArray(req.body?.itemIds) ||
            !req.body.itemIds.length
        ) {
            const error = new Error(
                "Select at least one item to publish."
            );
            error.statusCode = 400;
            throw error;
        }

        return service.completeWarehouseConfigs(
            req.params.storeId,
            req.body.itemIds,
            req.user
        );
    },
    "Configurations published successfully."
);

/* =========================================
   REACTIVATE CONFIGURATION
========================================= */

const reactivateWarehouseConfig = handle(
    (req) =>
        service.reactivateWarehouseConfig(
            req.params.storeId,
            req.params.itemId,
            req.user
        ),
    "Configuration reactivated successfully."
);

/* =========================================
   EXPORTS
========================================= */

module.exports = {
    getWarehouses,
    getDashboard,
    getUnconfiguredItems,
    generateWarehouseConfigs,
    getWarehouseItems,
    getWarehouseItemConfig,
    updateWarehouseItemConfig,
    bulkUpdateWarehouseConfigs,
    completeWarehouseConfigs,
    reactivateWarehouseConfig,
};
