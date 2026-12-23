const asyncHandler = require("express-async-handler");
const { StockUnit, StockUnitConversion } = require("../models/unit.models");
const AppError = require("../utils/AppError");

async function validatePair(fromUnitId, toUnitId, conversionFactor, excludeId = null) {
  if (!fromUnitId || !toUnitId) throw new AppError(400, "fromUnitId and toUnitId are required");
  if (String(fromUnitId) === String(toUnitId)) throw new AppError(400, "A unit cannot be converted to itself");

  const factor = Number(conversionFactor);
  if (!Number.isFinite(factor) || factor < 0.000001) {
    throw new AppError(400, "conversionFactor must be a number greater than or equal to 0.000001");
  }

  const [from, to] = await Promise.all([
    StockUnit.findById(fromUnitId),
    StockUnit.findById(toUnitId)
  ]);

  if (!from || !to) throw new AppError(404, "One or both selected units do not exist");
  if (!from.isActive || !to.isActive) throw new AppError(400, "Both units must be active");
  if (from.unitType !== to.unitType) {
    throw new AppError(400, "Global conversions are allowed only between units of the same unitType");
  }

  const duplicateFilter = { fromUnitId, toUnitId };
  if (excludeId) duplicateFilter._id = { $ne: excludeId };
  const duplicate = await StockUnitConversion.findOne(duplicateFilter);
  if (duplicate) throw new AppError(409, "A conversion for this From Unit and To Unit already exists");
}

exports.listConversions = asyncHandler(async (req, res) => {
  const { search = "", isActive } = req.query;
  const filter = {};
  if (isActive !== undefined) filter.isActive = isActive === "true";

  let query = StockUnitConversion.find(filter)
    .populate("fromUnitId", "name symbol unitType")
    .populate("toUnitId", "name symbol unitType")
    .sort({ createdAt: -1 });

  const records = await query;
  const needle = search.trim().toLowerCase();
  const data = needle
    ? records.filter((r) =>
      `${r.fromUnitId?.name} ${r.fromUnitId?.symbol} ${r.toUnitId?.name} ${r.toUnitId?.symbol}`
        .toLowerCase().includes(needle)
    )
    : records;

  res.json({ success: true, data });
});

exports.createConversion = asyncHandler(async (req, res) => {
  const { fromUnitId, toUnitId, conversionFactor, description = "" } = req.body;
  await validatePair(fromUnitId, toUnitId, conversionFactor);

  const conversion = await StockUnitConversion.create({
    fromUnitId, toUnitId, conversionFactor: Number(conversionFactor), description
  });

  await conversion.populate([
    { path: "fromUnitId", select: "name symbol unitType" },
    { path: "toUnitId", select: "name symbol unitType" }
  ]);

  res.status(201).json({ success: true, message: "Global conversion created", data: conversion });
});

exports.updateConversion = asyncHandler(async (req, res) => {
  const conversion = await StockUnitConversion.findById(req.params.id);
  if (!conversion) throw new AppError(404, "Conversion not found");

  const fromUnitId = req.body.fromUnitId || conversion.fromUnitId;
  const toUnitId = req.body.toUnitId || conversion.toUnitId;
  const factor = req.body.conversionFactor ?? conversion.conversionFactor;

  await validatePair(fromUnitId, toUnitId, factor, conversion._id);

  conversion.fromUnitId = fromUnitId;
  conversion.toUnitId = toUnitId;
  conversion.conversionFactor = Number(factor);
  if (req.body.description !== undefined) conversion.description = req.body.description;
  if (req.body.isActive !== undefined) conversion.isActive = req.body.isActive;

  await conversion.save();
  await conversion.populate([
    { path: "fromUnitId", select: "name symbol unitType" },
    { path: "toUnitId", select: "name symbol unitType" }
  ]);

  res.json({ success: true, message: "Global conversion updated", data: conversion });
});

exports.deleteConversion = asyncHandler(async (req, res) => {
  const conversion = await StockUnitConversion.findByIdAndDelete(req.params.id);
  if (!conversion) throw new AppError(404, "Conversion not found");
  res.json({ success: true, message: "Global conversion deleted", data: conversion });
});
