
const express = require("express");
const WarehouseItemConfig = express.Router();

const {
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
} = require("../controller/warehouseItemConfig.controller");
const { adminAuth, userAuth } = require('../middlewares/auth.middleware');

// Warehouse list
WarehouseItemConfig.get(
    "/warehouses",
    userAuth,
    getWarehouses
);

// Dashboard
WarehouseItemConfig.get(
    "/:storeId/dashboard",
    userAuth,
    getDashboard
);

// Get items available for configuration
WarehouseItemConfig.get(
    "/:storeId/unconfigured-items",
    userAuth,
    getUnconfiguredItems
);

// Generate selected item configurations
WarehouseItemConfig.post(
    "/:storeId/generate",
    userAuth,
    generateWarehouseConfigs
);

// Configured warehouse items
WarehouseItemConfig.get(
    "/:storeId/items",
    userAuth,
    getWarehouseItems
);

// Single item configuration
WarehouseItemConfig.get(
    "/:storeId/items/:itemId",
    userAuth,
    getWarehouseItemConfig
);

// Update single configuration
WarehouseItemConfig.patch(
    "/:storeId/items/:itemId",
    userAuth,
    updateWarehouseItemConfig
);

// Bulk update configurations
WarehouseItemConfig.patch(
    "/:storeId/bulk",
    userAuth,
    bulkUpdateWarehouseConfigs
);

// Publish configurations
WarehouseItemConfig.patch(
    "/:storeId/complete",
    userAuth,
    completeWarehouseConfigs
);

// Reactivate inactive configuration
WarehouseItemConfig.patch(
    "/:storeId/items/:itemId/reactivate",
    userAuth,
    reactivateWarehouseConfig
);

module.exports = WarehouseItemConfig;
