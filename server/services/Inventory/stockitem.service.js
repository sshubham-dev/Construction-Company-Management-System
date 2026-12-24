
const mongoose = require("mongoose");

const {
    Item,
    Stock_Group,
    Stock_Category,
    Stock,
    Stock_Unit,
} = require("../../models/stock.models");

const {
    Store,
    Warehouse_Item_Config,
    Inventory_Counter
} = require("../../models/store.models");
const {
    generateItemCode,
} = require("./inventoryCode.service");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalizeName = (value) => value?.trim();

const validateObjectId = (id, fieldName) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw createError(`Invalid ${fieldName}.`);
    }
};

const validateAndGetUnit = async (unitId, session) => {
    validateObjectId(unitId, "unit ID");

    const unit = await Stock_Unit.findOne({
        _id: unitId,
        isActive: true,
    }).session(session);

    if (!unit) {
        throw createError("Selected unit does not exist or is inactive.");
    }

    return unit;
};

const escapeRegex = (value) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateGroupAndCategory = async (
    groupId,
    categoryId,
    session
) => {
    validateObjectId(groupId, "stock group");
    validateObjectId(categoryId, "stock category");

    const [group, category] = await Promise.all([
        Stock_Group.findOne({
            _id: groupId,
            isActive: true,
        }).session(session),

        Stock_Category.findOne({
            _id: categoryId,
            groupId,
            isActive: true,
        }).session(session),
    ]);

    if (!group) {
        throw createError("Invalid or inactive stock group.");
    }

    if (!category) {
        throw createError(
            "Selected category does not belong to this stock group."
        );
    }

    if (!group.code || !category.code) {
        throw createError(
            "The selected group or category does not have a code. Please configure its code first."
        );
    }

    return { group, category };
};

const checkDuplicateItem = async ({
    name,
    code,
    excludeId,
    session,
}) => {
    const conditions = [];

    if (name) {
        conditions.push({
            name: {
                $regex: `^${escapeRegex(name)}$`,
                $options: "i",
            },
        });
    }

    if (code) {
        conditions.push({ code });
    }

    if (!conditions.length) return;

    const filter = { $or: conditions };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    const exists = await Item.findOne(filter).session(session);

    if (exists) {
        throw createError(
            "An item with this name or code already exists."
        );
    }
};

/**
 * Creates pending configurations for active warehouses
 * in the user's business unit.
 *
 * Does not create Stock balance records.
 */
const createWarehouseConfigurations = async ({
    itemId,
    user,
    session,
}) => {
    if (!user?.businessUnitId) {
        throw createError(
            "Your user account is not assigned to a business unit."
        );
    }

    const storeFilter = {
        businessUnitId: user.businessUnitId,
        type: "WAREHOUSE",
        isActive: true,
    };

    if (user.companyId) {
        storeFilter.companyId = user.companyId;
    }

    const warehouses = await Store.find(storeFilter)
        .select("_id")
        .session(session)
        .lean();

    if (!warehouses.length) return;

    const operations = warehouses.map((warehouse) => ({
        updateOne: {
            filter: {
                storeId: warehouse._id,
                itemId,
            },
            update: {
                $setOnInsert: {
                    storeId: warehouse._id,
                    itemId,
                    setupStatus: "PENDING",
                    isActive: true,
                    createdBy: user._id,
                },
            },
            upsert: true,
        },
    }));

    await Warehouse_Item_Config.bulkWrite(
        operations,
        {
            ordered: false,
            session,
        }
    );
};

const prepareItemData = (data, group, selectedUnit = null) => {
    const itemType = data.itemType || "INVENTORY";

    if (!["INVENTORY", "SERVICE", "ASSET", "MATERIAL"].includes(itemType)) {
        throw createError("Invalid item type.");
    }

    const procurementMode =
        data.procurementMode || "STORE_STOCK";

    if (
        !["STORE_STOCK", "DIRECT_PROCUREMENT", "BOTH"].includes(
            procurementMode
        )
    ) {
        throw createError("Invalid procurement mode.");
    }

    const affectsInventory =
        itemType === "SERVICE"
            ? false
            : data.affectsInventory !== undefined
                ? data.affectsInventory
                : group.affectsInventory;

    if (typeof affectsInventory !== "boolean") {
        throw createError(
            "affectsInventory must be true or false."
        );
    }

    if (group.isAsset && itemType !== "ASSET") {
        throw createError(
            "Items under an asset group must have itemType ASSET."
        );
    }

    if (itemType === "ASSET" && !group.isAsset) {
        throw createError(
            "Select an asset group for an asset item."
        );
    }

    const gstRate =
        data.gstRate === undefined ? 0 : Number(data.gstRate);

    if (!Number.isFinite(gstRate) || gstRate < 0) {
        throw createError(
            "GST rate must be a valid non-negative number."
        );
    }

    const gstType = data.gstType || "GOODS";

    if (!["GOODS", "SERVICE"].includes(gstType)) {
        throw createError("Invalid GST type.");
    }

    return {
        image: data.image,
        name: normalizeName(data.name),
        description: data.description?.trim(),

        groupId: data.groupId,
        categoryId: data.categoryId,

        unitId: selectedUnit?._id || data.unitId || null,
        unit: selectedUnit?.code || data.unit?.trim(),
        itemType,
        procurementMode,

        gstRate,
        gstType,
        hsnSacCode: data.hsnSacCode?.toString().trim(),

        // Accounting integration will be handled later.
        purchaseLedgerId: null,
        salesLedgerId: null,
        inventoryLedgerId: null,
        issueLedgerId: null,

        affectsInventory,

        trackSerialNo:
            itemType === "SERVICE"
                ? false
                : Boolean(data.trackSerialNo),

        trackBatch:
            itemType === "SERVICE"
                ? false
                : Boolean(data.trackBatch),

        expiryApplicable:
            itemType === "SERVICE"
                ? false
                : Boolean(data.expiryApplicable),

        brand: data.brand?.trim(),
        specification: data.specification?.trim(),
        attributes: data.attributes || [],

        isActive: data.isActive ?? true,
    };
};

const validateRequiredItemFields = (itemData) => {
    if (!itemData.name) {
        throw createError("Item name is required.");
    }

    if (!itemData.unit) {
        throw createError("Item unit is required.");
    }

    if (!Array.isArray(itemData.attributes)) {
        throw createError(
            "Item attributes must be an array."
        );
    }

    for (const attribute of itemData.attributes) {
        if (
            !attribute.name?.trim() ||
            !attribute.value?.trim()
        ) {
            throw createError(
                "Each attribute must have a name and value."
            );
        }
    }
};

const createStockItem = async (data, user) => {
    const session = await mongoose.startSession();

    try {
        let createdItem;

        await session.withTransaction(async () => {
            const { group, category } =
                await validateGroupAndCategory(
                    data.groupId,
                    data.categoryId,
                    session
                );

            const selectedUnit = await validateAndGetUnit(
                data.unitId,
                session
            );

            const itemData = prepareItemData(
                data,
                group,
                selectedUnit
            );

            validateRequiredItemFields(itemData);

            if (
                itemData.affectsInventory &&
                !user?.businessUnitId
            ) {
                throw createError(
                    "Your user account is not assigned to a business unit."
                );
            }

            // Ignore any code supplied by the frontend.
            itemData.code = await generateItemCode({
                group,
                category,
                session,
            });

            await checkDuplicateItem({
                name: itemData.name,
                session,
            });

            validateRequiredItemFields(itemData);

            const [item] = await Item.create(
                [{
                    ...itemData,
                    createdBy: user?._id,
                }],
                { session }
            );

            await createWarehouseConfigurations({
                itemId: item._id,
                user,
                session,
            });

            createdItem = item;
        });

        return createdItem;
    } finally {
        await session.endSession();
    }
};

const getStockItems = async (filters = {}) => {
    const query = { isActive: true };

    if (filters.groupId) {
        query.groupId = filters.groupId;
    }

    if (filters.categoryId) {
        query.categoryId = filters.categoryId;
    }

    if (filters.itemType) {
        query.itemType = filters.itemType;
    }

    if (filters.procurementMode) {
        query.procurementMode = filters.procurementMode;
    }

    if (filters.search?.trim()) {
        const search = escapeRegex(filters.search.trim());

        query.$or = [
            { name: { $regex: search, $options: "i" } },
            { code: { $regex: search, $options: "i" } },
            { brand: { $regex: search, $options: "i" } },
        ];
    }

    return Item.find(query)
        .populate(
            "groupId",
            "name code affectsInventory isConsumable isAsset"
        )
        .populate(
            "categoryId",
            "name code groupId"
        )
        .populate(
            "unitId",
            "name code dimension isActive"
        )
        .sort({ name: 1 })
        .lean();
};

const getStockItemById = async (id) => {
    validateObjectId(id, "item ID");

    const item = await Item.findById(id)
        .populate(
            "groupId",
            "name code affectsInventory isConsumable isAsset"
        )
        .populate(
            "categoryId",
            "name code groupId"
        )
        .populate(
            "unitId",
            "name code dimension isActive"
        );

    if (!item) {
        throw createError("Item not found.", 404);
    }

    return item;
};

const updateStockItem = async (id, data, user) => {
    validateObjectId(id, "item ID");

    if (data.code !== undefined) {
        throw createError(
            "Item code is system-generated and cannot be changed."
        );
    }

    const session = await mongoose.startSession();

    try {
        let updatedItem;

        await session.withTransaction(async () => {
            const item = await Item.findById(id).session(session);

            if (!item) {
                throw createError("Item not found.", 404);
            }

            const oldGroupId = String(item.groupId);
            const oldCategoryId = String(item.categoryId);

            const editableFields = [
                "image",
                "name",
                "description",
                "groupId",
                "categoryId",
                "unitId",
                "itemType",
                "procurementMode",
                "gstRate",
                "gstType",
                "hsnSacCode",
                "affectsInventory",
                "trackSerialNo",
                "trackBatch",
                "expiryApplicable",
                "brand",
                "specification",
                "attributes",
                "isActive",
            ];

            const updates = {};

            for (const field of editableFields) {
                if (data[field] !== undefined) {
                    updates[field] = data[field];
                }
            }

            const nextCategoryId =
                updates.categoryId ?? item.categoryId;

            let nextGroupId =
                updates.groupId ?? item.groupId;

            // If only Category is changed, automatically
            // use the Group assigned to that Category.
            if (
                updates.categoryId !== undefined &&
                updates.groupId === undefined
            ) {
                const selectedCategory = await Stock_Category.findOne({
                    _id: nextCategoryId,
                    isActive: true,
                }).session(session);

                if (!selectedCategory) {
                    throw createError(
                        "Invalid or inactive stock category."
                    );
                }

                nextGroupId = selectedCategory.groupId;
                updates.groupId = nextGroupId;
            }

            const { group, category } =
                await validateGroupAndCategory(
                    nextGroupId,
                    nextCategoryId,
                    session
                );

            const classificationChanged =
                oldGroupId !== String(nextGroupId) ||
                oldCategoryId !== String(nextCategoryId);

            const mergedData = {
                ...item.toObject(),
                ...updates,
                groupId: nextGroupId,
                categoryId: nextCategoryId,
            };

            let selectedUnit = null;

            // Validate a newly selected unit.
            // Existing legacy items without unitId remain supported.
            if (mergedData.unitId) {
                selectedUnit = await validateAndGetUnit(
                    mergedData.unitId,
                    session
                );
            } else if (updates.unitId !== undefined) {
                throw createError("Please select a valid unit.");
            }

            const prepared = prepareItemData(
                mergedData,
                group,
                selectedUnit
            );

            const fieldsToSave = [
                "image",
                "name",
                "description",
                "groupId",
                "categoryId",
                "unitId",
                "itemType",
                "procurementMode",
                "gstRate",
                "gstType",
                "hsnSacCode",
                "affectsInventory",
                "trackSerialNo",
                "trackBatch",
                "expiryApplicable",
                "brand",
                "specification",
                "attributes",
                "isActive",
            ];

            const dependentFields = [
                "itemType",
                "affectsInventory",
                "trackSerialNo",
                "trackBatch",
                "expiryApplicable",
            ];

            for (const field of fieldsToSave) {
                const wasSent = updates[field] !== undefined;

                const dependencyChanged =
                    dependentFields.some(
                        dependentField =>
                            updates[dependentField] !== undefined
                    );

                if (wasSent || dependencyChanged) {
                    item[field] = prepared[field];
                }
            }

            // Keep the legacy unit string synchronized with Unit Master.
            if (updates.unitId !== undefined) {
                item.unit = prepared.unit;
            }

            if (!item.name) {
                throw createError("Item name cannot be empty.");
            }

            if (!item.unit) {
                throw createError("Item unit cannot be empty.");
            }

            if (updates.attributes !== undefined) {
                validateRequiredItemFields({
                    name: item.name,
                    unit: item.unit,
                    attributes: item.attributes,
                });
            }

            await checkDuplicateItem({
                name:
                    updates.name !== undefined
                        ? item.name
                        : undefined,
                excludeId: item._id,
                session,
            });

            // Do not disable inventory while balances or reservations exist.
            if (
                item.affectsInventory &&
                !prepared.affectsInventory
            ) {
                const stockExists = await Stock.exists({
                    itemId: item._id,
                    $or: [
                        { quantity: { $ne: 0 } },
                        { reservedQty: { $ne: 0 } },
                    ],
                }).session(session);

                if (stockExists) {
                    throw createError(
                        "Inventory cannot be disabled while stock or reserved quantity exists."
                    );
                }
            }

            if (
                prepared.affectsInventory &&
                !user?.businessUnitId
            ) {
                throw createError(
                    "Your user account is not assigned to a business unit."
                );
            }

            // Only reclassifying an Item generates a new code.
            // Changing its name does not.
            if (classificationChanged) {
                item.code = await generateItemCode({
                    group,
                    category,
                    session,
                });
            }

            await item.save({ session });

            await createWarehouseConfigurations({
                itemId: item._id,
                user,
                session,
            });

            updatedItem = item;
        });

        return updatedItem;
    } finally {
        await session.endSession();
    }
};

const deactivateStockItem = async (id) => {
    validateObjectId(id, "item ID");

    const item = await Item.findById(id);

    if (!item) {
        throw createError("Item not found.", 404);
    }

    const stockExists = await Stock.exists({
        itemId: item._id,
        $or: [
            { quantity: { $ne: 0 } },
            { reservedQty: { $ne: 0 } },
        ],
    });

    if (stockExists) {
        throw createError(
            "This item has available or reserved stock. Clear the stock before deactivating it."
        );
    }

    item.isActive = false;
    await item.save();

    return item;
};

module.exports = {
    createStockItem,
    getStockItems,
    getStockItemById,
    updateStockItem,
    deactivateStockItem,
};
