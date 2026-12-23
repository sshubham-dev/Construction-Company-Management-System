const mongoose = require("mongoose");
const { StockUnit, StockUnitConversion } = require("../../models/unit.models");
const ApiError = require("../../utils/AppError");

/**
 * Converts a transaction quantity to an item's base unit.
 *
 * itemConversions format:
 * [{ unitId: ObjectId, factorToBase: Number, isActive: Boolean }]
 *
 * factorToBase always means: one alternative unit equals N base units.
 * The service deliberately accepts only a direct conversion to the base unit.
 * It never walks multi-hop conversion chains.
 */
async function convertToBaseUnit({
  quantity,
  fromUnitId,
  baseUnitId,
  itemConversions = []
}) {
  if (!Number.isFinite(Number(quantity)) || Number(quantity) < 0) {
    throw new ApiError(400, "Quantity must be a non-negative number");
  }

  if (!mongoose.isValidObjectId(fromUnitId) || !mongoose.isValidObjectId(baseUnitId)) {
    throw new ApiError(400, "Invalid unit ID");
  }

  const fromId = String(fromUnitId);
  const baseId = String(baseUnitId);

  if (fromId === baseId) {
    return { quantityInBaseUnit: Number(quantity), conversionFactorUsed: 1, source: "BASE_UNIT" };
  }

  const [fromUnit, baseUnit] = await Promise.all([
    StockUnit.findById(fromId),
    StockUnit.findById(baseId)
  ]);

  if (!fromUnit || !baseUnit || !fromUnit.isActive || !baseUnit.isActive) {
    throw new ApiError(400, "Source and base units must exist and be active");
  }

  // Item-specific conversion takes precedence, since packaging can vary by item.
  const itemRule = itemConversions.find(
    (rule) => String(rule.unitId) === fromId && rule.isActive !== false
  );

  if (itemRule) {
    const factor = Number(itemRule.factorToBase);
    if (!Number.isFinite(factor) || factor <= 0) {
      throw new ApiError(400, "Invalid item-specific conversion factor");
    }
    return {
      quantityInBaseUnit: Number(quantity) * factor,
      conversionFactorUsed: factor,
      source: "ITEM_SPECIFIC"
    };
  }

  // Global conversion must be a direct edge between the transaction unit and base unit.
  const direct = await StockUnitConversion.findOne({
    fromUnitId: fromId,
    toUnitId: baseId,
    isActive: true
  });

  if (direct) {
    if (fromUnit.unitType !== baseUnit.unitType) {
      throw new ApiError(400, "Global conversion requires matching unit types");
    }
    return {
      quantityInBaseUnit: Number(quantity) * direct.conversionFactor,
      conversionFactorUsed: direct.conversionFactor,
      source: "GLOBAL"
    };
  }

  const reverse = await StockUnitConversion.findOne({
    fromUnitId: baseId,
    toUnitId: fromId,
    isActive: true
  });

  if (reverse) {
    if (fromUnit.unitType !== baseUnit.unitType) {
      throw new ApiError(400, "Global conversion requires matching unit types");
    }
    const factor = 1 / reverse.conversionFactor;
    return {
      quantityInBaseUnit: Number(quantity) * factor,
      conversionFactorUsed: factor,
      source: "GLOBAL_REVERSE"
    };
  }

  throw new ApiError(
    400,
    "No direct conversion exists from the selected unit to this item's base unit. Configure an item-specific or global conversion."
  );
}

module.exports = { convertToBaseUnit };
