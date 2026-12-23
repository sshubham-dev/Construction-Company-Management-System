const asyncHandler = require("express-async-handler");
const { StockUnit, StockUnitConversion } = require("../models/unit.models");
const AppError = require("../utils/AppError");

exports.listUnits = asyncHandler(async (req, res) => {
  const { search = "", unitType, isActive, page = 1, limit = 50 } = req.query;
  const filter = {};

  if (search.trim()) {
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: safe, $options: "i" } },
      { symbol: { $regex: safe, $options: "i" } }
    ];
  }
  if (unitType) filter.unitType = unitType;
  if (isActive !== undefined) filter.isActive = isActive === "true";

  const pageNumber = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(limit) || 50));

  const [items, total] = await Promise.all([
    StockUnit.find(filter).sort({ name: 1 }).skip((pageNumber - 1) * pageSize).limit(pageSize),
    StockUnit.countDocuments(filter)
  ]);

  res.json({
    success: true,
    data: items,
    pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) }
  });
});

exports.getUnit = asyncHandler(async (req, res) => {
  const unit = await StockUnit.findById(req.params.id);
  if (!unit) throw new AppError(404, "Stock unit not found");
  res.json({ success: true, data: unit });
});

exports.createUnit = asyncHandler(async (req, res) => {
  const { name, symbol, unitType, description = "" } = req.body;
  if (!name || !symbol || !unitType) {
    throw new AppError(400, "name, symbol and unitType are required");
  }

  const unit = await StockUnit.create({ name, symbol, unitType, description });
  res.status(201).json({ success: true, message: "Stock unit created", data: unit });
});

exports.updateUnit = asyncHandler(async (req, res) => {
  const allowed = ["name", "symbol", "unitType", "description", "isActive"];
  const updates = {};
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  });

  const unit = await StockUnit.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true
  });
  if (!unit) throw new AppError(404, "Stock unit not found");
  res.json({ success: true, message: "Stock unit updated", data: unit });
});

// Hard deletion is allowed only when no global conversion references the unit.
// StockItem/transaction usage checks should be added when those models are integrated.
// Deactivation is the recommended operation for units that have ever been used.
exports.deleteUnit = asyncHandler(async (req, res) => {
  const unit = await StockUnit.findById(req.params.id);
  if (!unit) throw new AppError(404, "Stock unit not found");

  const conversionCount = await StockUnitConversion.countDocuments({
    $or: [{ fromUnitId: unit._id }, { toUnitId: unit._id }]
  });

  if (conversionCount > 0) {
    throw new AppError(409, "This unit is referenced by global conversions. Deactivate it instead.");
  }

  await unit.deleteOne();
  res.json({ success: true, message: "Stock unit deleted" });
});
