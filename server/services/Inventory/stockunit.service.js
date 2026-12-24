
const mongoose = require("mongoose");
const { Stock_Unit, Item } = require("../../models/stock.models");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw createError("Invalid unit ID.");
    }
};

const normalizeUnitData = (data = {}) => {
    const name = data.name?.trim();
    const code = data.code?.trim().toUpperCase();
    const dimension = data.dimension?.trim().toUpperCase();

    const allowedDimensions = [
        "QUANTITY",
        "WEIGHT",
        "LENGTH",
        "AREA",
        "VOLUME",
        "TIME",
        "PACKAGING",
        "OTHER",
    ];

    if (!name) {
        throw createError("Unit name is required.");
    }

    if (!code) {
        throw createError("Unit code is required.");
    }

    if (!dimension || !allowedDimensions.includes(dimension)) {
        throw createError("Valid unit dimension is required.");
    }

    return {
        name,
        code,
        dimension,
        description: data.description?.trim() || "",
    };
};

/* =====================================
   CREATE UNIT
===================================== */

const createUnit = async (data, user) => {
    const unitData = normalizeUnitData(data);

    const duplicate = await Stock_Unit.findOne({
        $or: [
            { code: unitData.code },
            { name: { $regex: `^${unitData.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
        ],
    });

    if (duplicate) {
        throw createError("Unit name or code already exists.");
    }

    return Stock_Unit.create({
        ...unitData,
        createdBy: user?._id,
    });
};

/* =====================================
   GET UNITS
===================================== */

const getUnits = async (filters = {}) => {
    const query = {};

    if (filters.isActive !== undefined) {
        query.isActive = filters.isActive === "true";
    }

    if (filters.dimension) {
        query.dimension = filters.dimension.toUpperCase();
    }

    if (filters.search?.trim()) {
        const search = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        query.$or = [
            { name: { $regex: search, $options: "i" } },
            { code: { $regex: search, $options: "i" } },
        ];
    }

    return Stock_Unit.find(query)
        .sort({ name: 1 })
        .lean();
};

/* =====================================
   GET UNIT BY ID
===================================== */

const getUnitById = async (id) => {
    validateId(id);

    const unit = await Stock_Unit.findById(id).lean();

    if (!unit) {
        throw createError("Unit not found.", 404);
    }

    return unit;
};

/* =====================================
   UPDATE UNIT
===================================== */

const updateUnit = async (id, data, user) => {
    validateId(id);

    const unit = await Stock_Unit.findById(id);

    if (!unit) {
        throw createError("Unit not found.", 404);
    }

    const unitData = normalizeUnitData({
        name: data.name ?? unit.name,
        code: data.code ?? unit.code,
        dimension: data.dimension ?? unit.dimension,
        description: data.description ?? unit.description,
    });

    const duplicate = await Stock_Unit.findOne({
        _id: { $ne: id },
        $or: [
            { code: unitData.code },
            { name: { $regex: `^${unitData.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
        ],
    });

    if (duplicate) {
        throw createError("Another unit already uses this name or code.");
    }

    // Do not allow changing a unit's dimension after it is assigned.
    if (unit.dimension !== unitData.dimension) {
        const assignedItem = await Item.exists({ unitId: unit._id });

        if (assignedItem) {
            throw createError(
                "Unit dimension cannot be changed because it is assigned to items."
            );
        }
    }

    unit.name = unitData.name;
    unit.code = unitData.code;
    unit.dimension = unitData.dimension;
    unit.description = unitData.description;
    unit.updatedBy = user?._id;

    await unit.save();

    return unit;
};

/* =====================================
   DEACTIVATE UNIT
===================================== */

const deactivateUnit = async (id, user) => {
    validateId(id);

    const unit = await Stock_Unit.findById(id);

    if (!unit) {
        throw createError("Unit not found.", 404);
    }

    if (!unit.isActive) {
        throw createError("Unit is already inactive.");
    }

    unit.isActive = false;
    unit.updatedBy = user?._id;

    await unit.save();

    return unit;
};

module.exports = {
    createUnit,
    getUnits,
    getUnitById,
    updateUnit,
    deactivateUnit,
};
