
const express = require("express");
const Stock_Item = express.Router();

const {
    createStockItem,
    getStockItems,
    getStockItemById,
    updateStockItem,
    deleteStockItem,
} = require("../controller/stockitem.controller");

const {
    createUnit,
    getUnits,
    getUnitById,
    updateUnit,
    deactivateUnit,
} = require("../controller/stockUnit.controller");

const { adminAuth, userAuth } = require("../middlewares/auth.middleware");


/* =========================
   UNIT MASTER
========================= */

Stock_Item.post("/units", userAuth, createUnit);

Stock_Item.get("/units", userAuth, getUnits);

Stock_Item.get("/units/:id", userAuth, getUnitById);

Stock_Item.put("/units/:id", userAuth, updateUnit);

Stock_Item.patch("/units/:id/deactivate", userAuth, deactivateUnit);


/* =========================
   ITEM
========================= */

Stock_Item.post("/", userAuth, createStockItem);

Stock_Item.get("/", userAuth, getStockItems);

Stock_Item.get("/:id", userAuth, getStockItemById);

Stock_Item.put("/:id", userAuth, updateStockItem);

Stock_Item.delete("/:id", userAuth, deleteStockItem);


module.exports = Stock_Item;
