
const { Stock_Group, Item } = require("../../models/stock.models");
const mongoose = require("mongoose");

const {
    generateUniqueGroupCode,
    syncGroupItemCodes,
} = require("./inventoryCode.service");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalizeName = (value) => value?.trim();

const validateGroupFlags = (data) => {
    const isAsset = data.isAsset ?? false;
    const isConsumable = data.isConsumable ?? false;

    if (isAsset && isConsumable) {
        throw createError("An asset group cannot be consumable.");
    }
};

const checkDuplicateName = async (name, excludeId) => {
    if (!name) return;

    const filter = {
        name: {
            $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            $options: "i",
        },
    };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    const exists = await Stock_Group.findOne(filter);

    if (exists) {
        throw createError("A stock group with this name already exists.");
    }
};

const createStockGroup = async (req, res) => {
    try {
        const {
            name,
            affectsInventory,
            isConsumable,
            isAsset,
            description,
        } = req.body;

        if (!name?.trim()) {
            throw new Error("Group name is required");
        }

        const normalizedName = name.trim();

        const exists = await Stock_Group.findOne({
            name: normalizedName,
        });

        if (exists) {
            throw new Error("Group already exists");
        }

        if (isAsset && isConsumable) {
            throw new Error("Asset cannot be consumable");
        }

        // Automatically generate code
        const code = await generateUniqueGroupCode(normalizedName);

        const group = await Stock_Group.create({
            name: normalizedName,
            code,
            affectsInventory,
            isConsumable,
            isAsset,
            description,
            isActive: true,
        });

        res.status(201).json({
            success: true,
            message: "Group created successfully",
            data: group,
        });
    } catch (err) {
        console.error(err);

        res.status(400).json({
            success: false,
            message: err.message,
        });
    }
};

const getStockGroups = async () => {
    return Stock_Group.find({ isActive: true })
        .sort({ name: 1 })
        .lean();
};

const getStockGroupById = async (id) => {
    const group = await Stock_Group.findById(id).lean();

    if (!group) {
        throw createError("Stock group not found.", 404);
    }

    return group;
};

const updateStockGroup = async (id, data) => {
    if (data.code !== undefined) {
        throw createError("Group code cannot be changed manually.");
    }

    const session = await mongoose.startSession();

    try {
        let updatedGroup;

        await session.withTransaction(async () => {
            const group = await Stock_Group.findById(id).session(session);

            if (!group) {
                throw createError("Stock group not found.", 404);
            }

            const updates = {};

            const allowedFields = [
                "name",
                "affectsInventory",
                "isConsumable",
                "isAsset",
                "description",
                "isActive",
            ];

            for (const field of allowedFields) {
                if (data[field] !== undefined) {
                    updates[field] = data[field];
                }
            }

            let codeChanged = false;

            if (updates.name !== undefined) {
                updates.name = normalizeName(updates.name);

                if (!updates.name) {
                    throw createError("Stock group name cannot be empty.");
                }

                await checkDuplicateName(updates.name, group._id);

                const newCode = await generateUniqueGroupCode(
                    updates.name,
                    group._id,
                    session
                );

                codeChanged = newCode !== group.code;
                updates.code = newCode;
            }

            validateGroupFlags({
                isAsset: updates.isAsset ?? group.isAsset,
                isConsumable: updates.isConsumable ?? group.isConsumable,
            });

            Object.assign(group, updates);

            await group.save({ session });

            if (codeChanged) {
                await syncGroupItemCodes({
                    groupId: group._id,
                    groupCode: group.code,
                    session,
                });
            }

            updatedGroup = group;
        });

        return updatedGroup;
    } finally {
        await session.endSession();
    }
};

const deactivateStockGroup = async (id) => {
    const group = await Stock_Group.findById(id);

    if (!group) {
        throw createError("Stock group not found.", 404);
    }

    const used = await Item.exists({
        groupId: group._id,
    });

    if (used) {
        throw createError(
            "This group is assigned to items and cannot be deactivated."
        );
    }

    group.isActive = false;

    await group.save();

    return group;
};

module.exports = {
    createStockGroup,
    getStockGroups,
    getStockGroupById,
    updateStockGroup,
    deactivateStockGroup,
};
