const express = require("express");
const asyncHandler = require("express-async-handler");
const { convertToBaseUnit } = require("../services/Inventory/unitConversion.service");
const AppError = require("../utils/AppError");
const router = express.Router();

// Utility endpoint for testing/resolving a quantity against an item's base unit.
// Item-specific rules are supplied by the caller until StockItem is implemented.
router.post("/to-base", asyncHandler(async (req, res) => {
  const { quantity, fromUnitId, baseUnitId, itemConversions = [] } = req.body;
  if (!Array.isArray(itemConversions)) throw new AppError(400, "itemConversions must be an array");

  const result = await convertToBaseUnit({
    quantity, fromUnitId, baseUnitId, itemConversions
  });

  res.json({ success: true, data: result });
}));

module.exports = router;
