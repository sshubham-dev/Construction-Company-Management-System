const express = require("express");
const Stock_Item = express.Router();


const {
    createStockItem,
    getStockItems,
    getStockItemById,
    updateStockItem,
    deleteStockItem,
} = require("../controller/stockitem.controller");
const { adminAuth, userAuth } = require('../middlewares/auth.middleware');


/* =========================
   ITEM
========================= */

Stock_Item.post("/", userAuth, createStockItem);

Stock_Item.get("/", userAuth, getStockItems);

Stock_Item.get("/:id", userAuth, getStockItemById);

Stock_Item.put("/:id", userAuth, updateStockItem);

Stock_Item.delete("/:id", userAuth, deleteStockItem);


module.exports = Stock_Item;