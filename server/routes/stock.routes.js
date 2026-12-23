
const express = require("express");
const Stock = express.Router();

const {
  getStocks,
  getStockById,
  getStockSummary,
  getItemStock,
  getStoreStock,
} = require("../controller/stock.controller");

const {
  getDashboardStores,
  getDashboardSummary,
  getDashboardMovement,
  getDashboardLowStock,
  getDashboardTopConsumed,
  getDashboardRecentTransactions,
} = require("../controller/stockDashboard.controller");
const { adminAuth, userAuth  } = require('../middlewares/auth.middleware');

// Dashboard routes first
Stock.get("/dashboard/stores", userAuth, getDashboardStores);
Stock.get("/dashboard/summary", userAuth, getDashboardSummary);
Stock.get("/dashboard/movement", userAuth, getDashboardMovement);
Stock.get("/dashboard/low-stock", userAuth, getDashboardLowStock);
Stock.get("/dashboard/top-consumed", userAuth, getDashboardTopConsumed);
Stock.get("/dashboard/recent-transactions", userAuth, getDashboardRecentTransactions);

// Existing stock routes
Stock.get("/", userAuth, getStocks);
Stock.get("/summary", userAuth, getStockSummary);
Stock.get("/store/:storeId", userAuth, getStoreStock);
Stock.get("/item/:itemId", userAuth, getItemStock);
Stock.get("/id/:id", userAuth, getStockById);

module.exports = Stock;
