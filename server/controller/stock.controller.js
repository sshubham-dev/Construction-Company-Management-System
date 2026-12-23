const {
  Stock,
  Item,
  Stock_Group,
  Stock_Transaction,
  Stock_Category,
} = require("../models/stock.models");
const { Ledger } = require("../models/ledger.models");
const {
  Store,
} = require("../models/store.models");
const {
  sendPushNotification,
  notifyRole,
} = require("../utils/pushNotification.js");
const { executeStockTransaction, initializeStockForItem } = require("../services/Inventory/stock.service.js");


/* =========================
   GET STOCKS 
========================= */
const getStocks = async (req, res) => {
  try {
    const { storeId, itemId } = req.query;

    const filter = { isActive: true };

    if (storeId) filter.storeId = storeId;
    if (itemId) filter.itemId = itemId;

    const stocks = await Stock.find(filter)
      .populate("itemId storeId")
      .lean();

    res.json({ success: true, data: stocks });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/* =========================
   GET STOCK
========================= */
const getStockById = async (req, res) => {
  try {
    const stock = await Stock.findById(req.params.id).populate(
      "itemId storeId",
    );

    if (!stock) throw new Error("Stock not found");

    res.json({ success: true, data: stock });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/* =========================
   STOCK SUMMARY
========================= */
const getStockSummary = async (req, res) => {
  try {
    const result = await Stock.aggregate([
      {
        $group: {
          _id: null,
          totalQty: { $sum: "$quantity" },
          totalValue: { $sum: "$stockValue" },
        },
      },
    ]);

    res.json({
      success: true,
      data: result[0] || { totalQty: 0, totalValue: 0 },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/* =========================
   ITEM-WISE STOCK
========================= */
const getItemStock = async (req, res) => {
  try {
    const data = await Stock.find({
      itemId: req.params.itemId,
    }).populate("storeId");

    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/* =========================
   STORE-WISE STOCK
========================= */
const getStoreStock = async (req, res) => {
  try {
    const data = await Stock.find({
      storeId: req.params.storeId,
    }).populate("itemId");

    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};


const reserveStock = async (req, res) => {
  try {
    const { stockId, quantity } = req.body;

    const stock = await Stock.findById(stockId);
    if (!stock) throw new Error("Stock not found");

    const availableQty = stock.quantity - stock.reservedQty;

    if (availableQty < quantity) {
      throw new Error("Insufficient stock");
    }

    stock.reservedQty += quantity;
    stock.availableQty = stock.quantity - stock.reservedQty;

    await stock.save();

    res.json({ success: true, data: stock });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

const releaseReservedStock = async (req, res) => {
  try {
    const { stockId, quantity } = req.body;

    const stock = await Stock.findById(stockId);
    if (!stock) throw new Error("Stock not found");

    stock.reservedQty = Math.max(0, stock.reservedQty - quantity);
    stock.availableQty = stock.quantity - stock.reservedQty;

    await stock.save();

    res.json({ success: true, data: stock });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};


/* =========================
   CREATE TRANSACTION
========================= */
const createStockTransaction = async (req, res) => {
  try {
    await executeStockTransaction({
      ...req.body,
      userId: req.user?._id,
    });

    res.status(201).json({
      success: true,
      message: "Stock transaction successful",
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

/* =========================
   STOCK TRANSACTIONS
========================= */
const getStockTransactions = async (req, res) => {
  try {
    const { itemId, storeId } = req.query;

    const filter = {};

    if (itemId) filter.itemId = itemId;

    if (storeId) {
      filter.$or = [
        { fromStoreId: storeId },
        { toStoreId: storeId },
      ];
    }

    const data = await Stock_Transaction.find(filter)
      .populate("itemId fromStoreId toStoreId")
      .sort({ createdAt: -1 });

    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};





module.exports = {
  getStocks,
  getStockById,
  getStockSummary,
  getItemStock,
  getStoreStock,

  createStockTransaction,
  getStockTransactions,
};
