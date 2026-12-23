
const mongoose = require("mongoose");

const {
    Item,
    Stock,
    Stock_Transaction,
    Stock_Group,
    Stock_Category,
} = require("../../models/stock.models");

const {
    Store,
    Warehouse_Item_Config,
} = require("../../models/store.models");

const CHUNK_SIZE = 500;

/* =========================================
   COMMON HELPERS
========================================= */

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, label = "ID") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw createError(`Invalid ${label}.`);
    }
};

const escapeRegex = (value) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const uniqueIds = (ids = []) =>
    [...new Set(ids.map((id) => String(id)))];

const getWarehouseForUser = async (storeId, user, session = null) => {
    validateId(storeId, "warehouse ID");

    if (!user?.businessUnitId) {
        throw createError(
            "User is not assigned to a business unit.",
            403
        );
    }

    const filter = {
        _id: storeId,
        type: "WAREHOUSE",
        isActive: true,
        businessUnitId: user.businessUnitId,
    };

    // Apply company scope only when user has a companyId.
    if (user.companyId) {
        filter.companyId = user.companyId;
    }

    let query = Store.findOne(filter);

    if (session) query = query.session(session);

    const warehouse = await query;

    if (!warehouse) {
        throw createError(
            "Warehouse not found or access denied.",
            404
        );
    }

    return warehouse;
};

const getEligibleItems = async (itemIds) => {
    return Item.find({
        _id: { $in: itemIds },
        isActive: true,
        affectsInventory: true,
        itemType: { $ne: "SERVICE" },
    })
        .select("_id name code itemType procurementMode groupId categoryId")
        .lean();
};

/* =========================================
   1. GET WAREHOUSES
========================================= */

const getWarehouses = async (user) => {
    if (!user?.businessUnitId) {
        throw createError("Business unit is missing.", 403);
    }

    const filter = {
        businessUnitId: user.businessUnitId,
        type: "WAREHOUSE",
        isActive: true,
    };

    if (user.companyId) {
        filter.companyId = user.companyId;
    }

    return Store.find(filter)
        .select("name code businessUnitId companyId")
        .sort({ name: 1 })
        .lean();
};

/* =========================================
   2. GET UNCONFIGURED ITEMS
   Used before generating configurations
========================================= */

const getUnconfiguredItems = async (
    storeId,
    user,
    filters = {}
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(
        100,
        Math.max(1, Number(filters.limit) || 25)
    );

    const skip = (page - 1) * limit;

    // Include inactive configurations too.
    // An existing inactive configuration must be reactivated,
    // not recreated.
    const configuredItemIds =
        await Warehouse_Item_Config.distinct("itemId", {
            storeId: warehouse._id,
        });

    const query = {
        isActive: true,
        affectsInventory: true,
        itemType: { $ne: "SERVICE" },
        _id: { $nin: configuredItemIds },
    };

    if (filters.groupId) {
        validateId(filters.groupId, "group ID");
        query.groupId = filters.groupId;
    }

    if (filters.categoryId) {
        validateId(filters.categoryId, "category ID");
        query.categoryId = filters.categoryId;
    }

    if (filters.itemType) {
        const allowed = [
            "INVENTORY",
            "MATERIAL",
            "ASSET",
        ];

        if (!allowed.includes(filters.itemType)) {
            throw createError("Invalid item type.");
        }

        query.itemType = filters.itemType;
    }

    if (filters.procurementMode) {
        const allowed = [
            "STORE_STOCK",
            "DIRECT_PROCUREMENT",
            "BOTH",
        ];

        if (!allowed.includes(filters.procurementMode)) {
            throw createError("Invalid procurement mode.");
        }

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

    const [data, total] = await Promise.all([
        Item.find(query)
            .populate("groupId", "name code")
            .populate("categoryId", "name code")
            .sort({ name: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        Item.countDocuments(query),
    ]);

    return {
        warehouse,
        data,
        pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
        },
    };
};

/* =========================================
   3. GENERATE SELECTED CONFIGURATIONS
========================================= */

const generateWarehouseConfigs = async (
    storeId,
    itemIds,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    if (!Array.isArray(itemIds) || !itemIds.length) {
        throw createError("Select at least one item.");
    }

    const ids = uniqueIds(itemIds);

    if (ids.length > 500) {
        throw createError(
            "Maximum 500 items can be generated at once."
        );
    }

    ids.forEach((id) => validateId(id, "item ID"));

    const items = await getEligibleItems(ids);

    if (items.length !== ids.length) {
        throw createError(
            "Some selected items are inactive or not eligible for inventory configuration."
        );
    }

    const operations = items.map((item) => ({
        updateOne: {
            filter: {
                storeId: warehouse._id,
                itemId: item._id,
            },
            update: {
                $setOnInsert: {
                    storeId: warehouse._id,
                    itemId: item._id,
                    setupStatus: "PENDING",
                    isActive: true,
                    createdBy: user._id,
                },
            },
            upsert: true,
        },
    }));

    const result = await Warehouse_Item_Config.bulkWrite(
        operations,
        { ordered: false }
    );

    const created = result.upsertedCount || 0;

    return {
        selected: ids.length,
        created,
        alreadyConfigured: ids.length - created,
        message: "Warehouse configurations generated successfully.",
    };
};

/* =========================================
   4. DASHBOARD SUMMARY
========================================= */


const getDashboard = async (storeId, user) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    const [
        pending,
        draft,
        active,
        inactive,
        configuredTotal,
        eligibleTotal,
    ] = await Promise.all([
        Warehouse_Item_Config.countDocuments({
            storeId: warehouse._id,
            setupStatus: "PENDING",
            isActive: true,
        }),

        Warehouse_Item_Config.countDocuments({
            storeId: warehouse._id,
            setupStatus: "DRAFT",
            isActive: true,
        }),

        Warehouse_Item_Config.countDocuments({
            storeId: warehouse._id,
            setupStatus: "ACTIVE",
            isActive: true,
        }),

        Warehouse_Item_Config.countDocuments({
            storeId: warehouse._id,
            isActive: false,
        }),

        Warehouse_Item_Config.countDocuments({
            storeId: warehouse._id,
        }),

        Item.countDocuments({
            isActive: true,
            affectsInventory: true,
            itemType: { $ne: "SERVICE" },
        }),
    ]);

    return {
        warehouse,
        summary: {
            eligibleItems: eligibleTotal,
            total: configuredTotal,
            pending,
            draft,
            active,
            inactive,
            unconfigured: Math.max(
                0,
                eligibleTotal - configuredTotal
            ),
            progress: eligibleTotal
                ? Number(
                    ((active / eligibleTotal) * 100).toFixed(2)
                )
                : 0,
            configuredActive: pending + draft + active,
        },
    };
};


/* =========================================
   5. GET CONFIGURED WAREHOUSE ITEMS
========================================= */

const getWarehouseItems = async (
    storeId,
    user,
    filters = {}
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(
        500,
        Math.max(1, Number(filters.limit) || 25)
    );

    const skip = (page - 1) * limit;
    const matchQuery = {
        storeId: new mongoose.Types.ObjectId(storeId),
    };

    if (filters.isActive !== undefined) {
        matchQuery.isActive = filters.isActive === "true";
    } else {
        matchQuery.isActive = true;
    }
    const pipeline = [
        {
            $match: matchQuery,
        },
        {
            $lookup: {
                from: Item.collection.name,
                localField: "itemId",
                foreignField: "_id",
                as: "item",
            },
        },
        { $unwind: "$item" },
        {
            $match: {
                "item.isActive": true,
                "item.affectsInventory": true,
                "item.itemType": { $ne: "SERVICE" },
            },
        },
    ];

    if (filters.groupId) {
        validateId(filters.groupId, "group ID");

        pipeline.push({
            $match: {
                "item.groupId": new mongoose.Types.ObjectId(
                    filters.groupId
                ),
            },
        });
    }

    if (filters.categoryId) {
        validateId(filters.categoryId, "category ID");

        pipeline.push({
            $match: {
                "item.categoryId": new mongoose.Types.ObjectId(
                    filters.categoryId
                ),
            },
        });
    }

    if (filters.itemType) {
        pipeline.push({
            $match: {
                "item.itemType": filters.itemType,
            },
        });
    }

    if (filters.procurementMode) {
        pipeline.push({
            $match: {
                "item.procurementMode": filters.procurementMode,
            },
        });
    }

    if (filters.setupStatus) {
        if (!["PENDING", "DRAFT", "ACTIVE"].includes(filters.setupStatus)) {
            throw createError("Invalid setup status.");
        }

        pipeline.push({
            $match: {
                setupStatus: filters.setupStatus,
            },
        });
    }

    if (filters.search?.trim()) {
        const search = escapeRegex(filters.search.trim());

        pipeline.push({
            $match: {
                $or: [
                    {
                        "item.name": {
                            $regex: search,
                            $options: "i",
                        },
                    },
                    {
                        "item.code": {
                            $regex: search,
                            $options: "i",
                        },
                    },
                    {
                        "item.brand": {
                            $regex: search,
                            $options: "i",
                        },
                    },
                ],
            },
        });
    }

    pipeline.push(
        {
            $lookup: {
                from: Stock_Group.collection.name,
                localField: "item.groupId",
                foreignField: "_id",
                as: "group",
            },
        },
        {
            $lookup: {
                from: Stock_Category.collection.name,
                localField: "item.categoryId",
                foreignField: "_id",
                as: "category",
            },
        },
        {
            $facet: {
                data: [
                    { $sort: { "item.name": 1 } },
                    { $skip: skip },
                    { $limit: limit },
                ],
                total: [{ $count: "count" }],
            },
        }
    );

    const [result] = await Warehouse_Item_Config.aggregate(pipeline);

    const data = (result?.data || []).map((row) => ({
        _id: row._id,
        storeId: row.storeId,
        item: row.item,
        group: row.group[0] || null,
        category: row.category[0] || null,
        pricing: row.pricing || {},
        stockSettings: row.stockSettings || {},
        openingStock: row.openingStock || {
            quantity: 0,
            status: "NOT_SET",
        },
        setupStatus: row.setupStatus,
        isActive: row.isActive,
    }));

    const total = result?.total?.[0]?.count || 0;

    return {
        data,
        pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
        },
    };
};

/* =========================================
   6. GET SINGLE CONFIGURATION
========================================= */

const getWarehouseItemConfig = async (
    storeId,
    itemId,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    validateId(itemId, "item ID");

    const config = await Warehouse_Item_Config.findOne({
        storeId: warehouse._id,
        itemId,
    }).populate({
        path: "itemId",
        populate: [
            { path: "groupId", select: "name code" },
            { path: "categoryId", select: "name code" },
        ],
    });

    if (!config) {
        throw createError(
            "Warehouse item configuration not found.",
            404
        );
    }

    return config;
};

/* =========================================
   7. CONFIGURATION VALIDATION
========================================= */

const validateNumber = (value, field) => {
    if (
        value === null ||
        value === "" ||
        typeof value === "boolean"
    ) {
        throw createError(`${field} must be a valid number.`);
    }

    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        throw createError(
            `${field} must be a non-negative number.`
        );
    }

    return number;
};

const calculateIssueRate = (
    purchaseRate,
    marginType,
    marginValue
) => {
    const purchase = Number(purchaseRate) || 0;
    const margin = Number(marginValue) || 0;

    const marginAmount =
        marginType === "PERCENTAGE"
            ? (purchase * margin) / 100
            : margin;

    return Number((purchase + marginAmount).toFixed(2));
};

const prepareConfigUpdates = (body = {}) => {
    const updates = {};

    const pricingFields = [
        "defaultPurchaseRate",
        "marginValue",
    ];

    const stockFields = [
        "minimumLevel",
        "maximumLevel",
        "reorderLevel",
        "reorderQuantity",
    ];

    if (body.pricing !== undefined) {
        if (
            !body.pricing ||
            typeof body.pricing !== "object" ||
            Array.isArray(body.pricing)
        ) {
            throw createError("Invalid pricing data.");
        }

        if (body.pricing.issueRate !== undefined) {
            throw createError(
                "Issue rate is automatically calculated and cannot be entered manually."
            );
        }

        for (const field of pricingFields) {
            if (body.pricing[field] !== undefined) {
                updates[`pricing.${field}`] = validateNumber(
                    body.pricing[field],
                    field
                );
            }
        }

        if (body.pricing.marginType !== undefined) {
            if (
                !["FIXED", "PERCENTAGE"].includes(
                    body.pricing.marginType
                )
            ) {
                throw createError("Invalid margin type.");
            }

            updates["pricing.marginType"] =
                body.pricing.marginType;
        }

        // These fields are maintained by procurement operations.
        if (
            body.pricing.lastPurchaseRate !== undefined ||
            body.pricing.approvedAveragePurchaseRate !== undefined ||
            body.pricing.lastPriceUpdatedAt !== undefined
        ) {
            throw createError(
                "Purchase history fields are system-managed."
            );
        }
    }

    if (body.stockSettings !== undefined) {
        if (
            !body.stockSettings ||
            typeof body.stockSettings !== "object" ||
            Array.isArray(body.stockSettings)
        ) {
            throw createError("Invalid stock settings.");
        }

        for (const field of stockFields) {
            if (body.stockSettings[field] !== undefined) {
                updates[`stockSettings.${field}`] =
                    validateNumber(
                        body.stockSettings[field],
                        field
                    );
            }
        }
    }

    return updates;
};

const prepareOpeningStockUpdate = (openingStock, config) => {
    if (openingStock === undefined) return {};

    if (
        !openingStock ||
        typeof openingStock !== "object" ||
        Array.isArray(openingStock)
    ) {
        throw createError("Invalid opening stock data.");
    }

    if (config.openingStock?.status === "POSTED") {
        throw createError(
            "Opening stock has already been posted and cannot be changed."
        );
    }

    const updates = {};

    if (openingStock.quantity !== undefined) {
        updates["openingStock.quantity"] = validateNumber(
            openingStock.quantity,
            "Opening stock quantity"
        );

        updates["openingStock.status"] = "DRAFT";
        updates["openingStock.updatedAt"] = new Date();
    }

    return updates;
};

const validateUpdatesForItem = (updates, item) => {
    const procurementMode =
        item.procurementMode || "STORE_STOCK";

    const isAsset = item.itemType === "ASSET";
    const isDirect =
        procurementMode === "DIRECT_PROCUREMENT";

    // Direct procurement and asset configuration do not use
    // warehouse issue margin or reorder settings.
    if (isAsset || isDirect) {
        const restrictedFields = [
            "pricing.issueRate",
            "pricing.marginValue",
            "pricing.marginType",
            "stockSettings.minimumLevel",
            "stockSettings.maximumLevel",
            "stockSettings.reorderLevel",
            "stockSettings.reorderQuantity",
        ];

        for (const field of restrictedFields) {
            if (updates[field] !== undefined) {
                const value = updates[field];

                if (
                    (field === "pricing.marginType" && value !== "FIXED") ||
                    (field !== "pricing.marginType" && value !== 0)
                ) {
                    throw createError(
                        `${field} is not applicable to this item.`
                    );
                }
            }
        }
    }
};

const validateStockRelationships = (updates, existing) => {
    const minimum =
        updates["stockSettings.minimumLevel"] ??
        existing.stockSettings.minimumLevel;

    const maximum =
        updates["stockSettings.maximumLevel"] ??
        existing.stockSettings.maximumLevel;

    const reorder =
        updates["stockSettings.reorderLevel"] ??
        existing.stockSettings.reorderLevel;

    if (maximum > 0 && minimum > maximum) {
        throw createError(
            "Minimum stock cannot exceed maximum stock."
        );
    }

    if (maximum > 0 && reorder > maximum) {
        throw createError(
            "Reorder level cannot exceed maximum stock."
        );
    }
};

/* =========================================
   8. UPDATE ONE CONFIGURATION
========================================= */

const updateWarehouseItemConfig = async (
    storeId,
    itemId,
    body,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    validateId(itemId, "item ID");

    const config = await Warehouse_Item_Config.findOne({
        storeId: warehouse._id,
        itemId,
        isActive: true,
    });

    if (!config) {
        throw createError("Configuration not found.", 404);
    }

    const item = await Item.findById(itemId).lean();

    if (!item || !item.isActive || !item.affectsInventory) {
        throw createError(
            "Item is inactive or not eligible for inventory configuration."
        );
    }

    const updates = {
        ...prepareConfigUpdates(body),
        ...prepareOpeningStockUpdate(body.openingStock, config),
    };

    if (!Object.keys(updates).length) {
        throw createError(
            "No valid configuration fields supplied."
        );
    }

    validateUpdatesForItem(updates, item);

    // Automatically calculate issue rate
    const procurementMode =
        item.procurementMode || "STORE_STOCK";

    const isSpecialItem =
        item.itemType === "ASSET" ||
        procurementMode === "DIRECT_PROCUREMENT";

    if (!isSpecialItem) {
        const purchaseRate =
            updates["pricing.defaultPurchaseRate"] ??
            config.pricing.defaultPurchaseRate ??
            0;

        const marginType =
            updates["pricing.marginType"] ??
            config.pricing.marginType ??
            "FIXED";

        const marginValue =
            updates["pricing.marginValue"] ??
            config.pricing.marginValue ??
            0;

        updates["pricing.issueRate"] = calculateIssueRate(
            purchaseRate,
            marginType,
            marginValue
        );
    }

    validateStockRelationships(updates, config);

    updates.updatedBy = user._id;

    // Saving an individual configuration makes it a Draft.
    // Never change an already Active configuration back to Draft.
    if (
        config.setupStatus === "PENDING" &&
        Object.keys(updates).length > 0
    ) {
        updates.setupStatus = "DRAFT";
    }

    return Warehouse_Item_Config.findByIdAndUpdate(
        config._id,
        { $set: updates },
        {
            new: true,
            runValidators: true,
        }
    );
};

/* =========================================
   9. BULK UPDATE CONFIGURATIONS
========================================= */


const bulkUpdateWarehouseConfigs = async (
    storeId,
    body,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    const itemIds = uniqueIds(body?.itemIds || []);

    if (!itemIds.length) {
        throw createError("Select at least one item.");
    }

    if (itemIds.length > 500) {
        throw createError(
            "Maximum 500 items per bulk update."
        );
    }

    itemIds.forEach((id) => validateId(id, "item ID"));

    const updates = prepareConfigUpdates(body);

    if (!Object.keys(updates).length) {
        throw createError(
            "No configuration fields supplied."
        );
    }

    const configs = await Warehouse_Item_Config.find({
        storeId: warehouse._id,
        itemId: { $in: itemIds },
        isActive: true,
    });

    if (configs.length !== itemIds.length) {
        throw createError(
            "Some selected items do not have active configurations."
        );
    }

    const items = await Item.find({
        _id: { $in: itemIds },
        isActive: true,
        affectsInventory: true,
    }).lean();

    if (items.length !== itemIds.length) {
        throw createError(
            "Some selected items are inactive or not eligible."
        );
    }

    const itemMap = new Map(
        items.map((item) => [String(item._id), item])
    );

    for (const config of configs) {
        const item = itemMap.get(String(config.itemId));

        validateUpdatesForItem(updates, item);
        validateStockRelationships(updates, config);
    }

    const result = await Warehouse_Item_Config.updateMany(
        {
            storeId: warehouse._id,
            itemId: { $in: itemIds },
            isActive: true,
        },
        {
            $set: {
                ...updates,
                updatedBy: user._id,
            },
        },
        { runValidators: true }
    );

    return {
        matched: result.matchedCount,
        modified: result.modifiedCount,
    };
};


/* =========================================
   10. PUBLISH CONFIGURATIONS
========================================= */



const completeWarehouseConfigs = async (
    storeId,
    itemIds,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    if (!Array.isArray(itemIds) || !itemIds.length) {
        throw createError("Select Draft items to publish.");
    }

    const ids = uniqueIds(itemIds);

    if (ids.length > 500) {
        throw createError("Maximum 500 items can be published at once.");
    }

    ids.forEach((id) => validateId(id, "item ID"));

    const session = await mongoose.startSession();
    let response;

    try {
        await session.withTransaction(async () => {
            const configs = await Warehouse_Item_Config.find({
                storeId: warehouse._id,
                itemId: { $in: ids },
                isActive: true,
                setupStatus: "DRAFT",
            })
                .session(session)
                .populate("itemId");

            if (configs.length !== ids.length) {
                throw createError(
                    "Some selected items are not saved as Draft. Refresh and try again."
                );
            }

            let stockCreated = 0;
            let stockLinked = 0;
            let stockAlreadyLinked = 0;
            let openingStockPosted = 0;
            let openingStockSkipped = 0;
            let directProcurement = 0;
            let assets = 0;

            for (const config of configs) {
                const item = config.itemId;

                if (
                    !item ||
                    !item.isActive ||
                    !item.affectsInventory ||
                    item.itemType === "SERVICE"
                ) {
                    throw createError(
                        "An item is inactive or not eligible for publishing."
                    );
                }

                const procurementMode =
                    item.procurementMode || "STORE_STOCK";

                if (
                    !["STORE_STOCK", "DIRECT_PROCUREMENT", "BOTH"]
                        .includes(procurementMode)
                ) {
                    throw createError(
                        `Invalid procurement mode for ${item.name}.`
                    );
                }

                if (item.itemType === "ASSET") {
                    assets++;
                }

                if (procurementMode === "DIRECT_PROCUREMENT") {
                    directProcurement++;
                }

                // ------------------------------------
                // 1. GET CONFIGURED VALUATION RATES
                // ------------------------------------

                const pricing = config.pricing || {};

                const defaultPurchaseRate = Number(
                    pricing.defaultPurchaseRate ?? 0
                );

                const approvedAveragePurchaseRate = Number(
                    pricing.approvedAveragePurchaseRate ?? 0
                );

                const configuredAverageRate =
                    approvedAveragePurchaseRate > 0
                        ? approvedAveragePurchaseRate
                        : defaultPurchaseRate;

                const configuredLastPurchaseRate =
                    Number(pricing.lastPurchaseRate ?? 0) > 0
                        ? Number(pricing.lastPurchaseRate)
                        : defaultPurchaseRate;

                // ------------------------------------
                // 2. CREATE OR LINK STOCK
                // ------------------------------------

                let stock = await Stock.findOne({
                    itemId: item._id,
                    storeId: warehouse._id,
                }).session(session);

                if (!stock) {
                    [stock] = await Stock.create(
                        [{
                            itemId: item._id,
                            storeId: warehouse._id,
                            warehouseItemConfigId: config._id,
                            quantity: 0,
                            reservedQty: 0,
                            avgRate: configuredAverageRate,
                            stockValue: 0,
                            lastPurchaseRate:
                                configuredLastPurchaseRate,
                        }],
                        { session }
                    );

                    stockCreated++;
                } else {
                    if (
                        stock.warehouseItemConfigId &&
                        String(stock.warehouseItemConfigId) !==
                        String(config._id)
                    ) {
                        throw createError(
                            `Stock for ${item.name} is linked to another configuration.`
                        );
                    }

                    if (!stock.warehouseItemConfigId) {
                        stock.warehouseItemConfigId = config._id;
                        stockLinked++;
                    } else {
                        stockAlreadyLinked++;
                    }

                    // Only initialize valuation from configuration
                    // when this stock has no existing quantity/value.
                    if (
                        Number(stock.quantity || 0) === 0 &&
                        Number(stock.stockValue || 0) === 0
                    ) {
                        stock.avgRate = configuredAverageRate;
                        stock.stockValue = 0;
                    }

                    stock.lastPurchaseRate =
                        configuredLastPurchaseRate;

                    await stock.save({ session });
                }

                // ------------------------------------
                // 3. PROCESS OPENING STOCK
                // ------------------------------------

                const opening = config.openingStock || {};
                const openingQty = Number(opening.quantity || 0);

                if (opening.status === "POSTED") {
                    openingStockSkipped++;
                } else if (opening.status === "DRAFT") {
                    if (openingQty > 0) {
                        const configuredRate =
                            configuredAverageRate;

                        const openingAmount =
                            openingQty * configuredRate;

                        // Prevent duplicate opening transaction.
                        const existingOpeningTransaction =
                            await Stock_Transaction.findOne({
                                referenceId: config._id,
                                referenceLineId: config._id,
                                storeId: warehouse._id,
                                type: "IN",
                                source: "OPENING",
                            }).session(session);

                        if (existingOpeningTransaction) {
                            throw createError(
                                `Opening stock transaction already exists for ${item.name}.`
                            );
                        }

                        const previousQty =
                            Number(stock.quantity || 0);

                        const previousValue =
                            Number(stock.stockValue || 0);

                        const newQty =
                            previousQty + openingQty;

                        const newValue =
                            previousValue + openingAmount;

                        const newAverageRate =
                            newQty > 0
                                ? newValue / newQty
                                : 0;

                        // Create opening stock ledger entry.
                        const transaction = await Stock_Transaction.create(
                            [{
                                itemId: item._id,
                                storeId: warehouse._id,
                                quantity: openingQty,
                                rate: configuredRate,
                                amount: openingAmount,
                                type: "IN",
                                source: "OPENING",
                                referenceId: config._id,
                                referenceModel:
                                    "Warehouse_Item_Config",
                                referenceLineId: config._id,
                                transactionNumber:
                                    `OPEN-${String(config._id)}`,
                                date: new Date(),
                                balanceAfter: newQty,
                                remarks:
                                    "Warehouse opening stock",
                                createdBy: user._id,
                            }],
                            { session }
                        );

                        if (!transaction) {
                            throw createError(
                                `Failed to create opening stock transaction for ${item.name}.`
                            );
                        }

                        stock.quantity = newQty;
                        stock.stockValue = newValue;
                        stock.avgRate = newAverageRate;
                        stock.lastPurchaseRate =
                            configuredLastPurchaseRate;
                        stock.lastTransactionAt = new Date();

                        await stock.save({ session });

                        openingStockPosted++;
                    } else {
                        openingStockSkipped++;
                    }

                    config.openingStock.status = "POSTED";
                    config.openingStock.postedAt = new Date();
                    config.openingStock.postedBy = user._id;
                }

                // ------------------------------------
                // 4. ACTIVATE CONFIGURATION
                // ------------------------------------

                config.setupStatus = "ACTIVE";
                config.updatedBy = user._id;

                await config.save({ session });
            }

            response = {
                published: configs.length,
                stockCreated,
                stockLinked,
                stockAlreadyLinked,
                openingStockPosted,
                openingStockSkipped,
                directProcurement,
                assets,
            };
        });
    } finally {
        await session.endSession();
    }

    return response;
};



/* =========================================
   11. REACTIVATE CONFIGURATION
========================================= */

const reactivateWarehouseConfig = async (
    storeId,
    itemId,
    user
) => {
    const warehouse = await getWarehouseForUser(storeId, user);

    validateId(itemId, "item ID");

    const config = await Warehouse_Item_Config.findOne({
        storeId: warehouse._id,
        itemId,
    });

    if (!config) {
        throw createError("Configuration not found.", 404);
    }

    const item = await Item.findById(itemId).lean();

    if (
        !item ||
        !item.isActive ||
        !item.affectsInventory ||
        item.itemType === "SERVICE"
    ) {
        throw createError(
            "This item cannot be reactivated."
        );
    }

    config.isActive = true;
    config.updatedBy = user._id;

    await config.save();

    return config;
};

/* =========================================
   12. EXPORTS
========================================= */

module.exports = {
    getWarehouses,
    getUnconfiguredItems,
    generateWarehouseConfigs,
    getDashboard,
    getWarehouseItems,
    getWarehouseItemConfig,
    updateWarehouseItemConfig,
    bulkUpdateWarehouseConfigs,
    completeWarehouseConfigs,
    reactivateWarehouseConfig,
};
