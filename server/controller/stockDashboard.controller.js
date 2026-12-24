
const mongoose = require("mongoose");

const {
    Stock,
    Item,
    Stock_Transaction,
} = require("../models/stock.models");

const {
    Store,
    Warehouse_Item_Config,
} = require("../models/store.models");

/* =========================================
   COMMON HELPERS
========================================= */

const sendError = (res, error) => {
    return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message || "Dashboard request failed.",
    });
};

const validateId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        const error = new Error("Invalid store ID.");
        error.statusCode = 400;
        throw error;
    }
};

const getUserStoreFilter = (user) => {
    // console.log("user", user)
    if (!user?.businessUnitId) {
        const error = new Error("Business unit is missing from user account.");
        error.statusCode = 403;
        throw error;
    }

    const filter = {
        businessUnitId: user.businessUnitId,
        isActive: true,
    };

    if (user.companyId) {
        filter.companyId = user.companyId;
    }

    return filter;
};

const getSelectedStore = async (storeId, user) => {
    validateId(storeId);

    const filter = {
        _id: storeId,
        ...getUserStoreFilter(user),
    };

    const store = await Store.findOne(filter).lean();

    if (!store) {
        const error = new Error("Store not found or access denied.");
        error.statusCode = 404;
        throw error;
    }

    return store;
};

const getPeriod = (value) => {
    const days = Number(value || 30);

    if (![7, 30, 90].includes(days)) {
        const error = new Error("Period must be 7, 30 or 90 days.");
        error.statusCode = 400;
        throw error;
    }

    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (days - 1));

    return { days, from, to: new Date() };
};

const getAvailableQty = (stock) =>
    Math.max(0, Number(stock.quantity || 0) -
        Number(stock.reservedQty || 0));

/* =========================================
   1. ACTIVE STORES FOR SELECTOR
========================================= */

const getDashboardStores = async (req, res) => {
    try {
        const stores = await Store.find(getUserStoreFilter(req.user))
            .select("_id name code type")
            .sort({ type: -1, name: 1 })
            .lean();

        return res.json({
            success: true,
            data: stores,
        });
    } catch (error) {
        console.log(error)
        return sendError(res, error);
    }
};

/* =========================================
   2. DASHBOARD SUMMARY
========================================= */

const getDashboardSummary = async (req, res) => {
    try {
        const { storeId } = req.query;

        const store = await getSelectedStore(storeId, req.user);

        const [result] = await Stock.aggregate([
            {
                $match: {
                    storeId: new mongoose.Types.ObjectId(storeId),
                    isActive: true,
                },
            },
            {
                $group: {
                    _id: null,

                    totalItems: { $sum: 1 },

                    totalQty: { $sum: "$quantity" },

                    reservedQty: { $sum: "$reservedQty" },

                    totalValue: { $sum: "$stockValue" },

                    outOfStockCount: {
                        $sum: {
                            $cond: [
                                { $lte: ["$quantity", 0] },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
        ]);

        const summary = result || {
            totalItems: 0,
            totalQty: 0,
            reservedQty: 0,
            totalValue: 0,
            outOfStockCount: 0,
        };

        summary.availableQty =
            Number(summary.totalQty || 0) -
            Number(summary.reservedQty || 0);

        let lowStockCount = 0;

        // Reorder settings exist on warehouse configurations.
        if (store.type === "WAREHOUSE") {
            const configs = await Warehouse_Item_Config.find({
                storeId,
                isActive: true,
                setupStatus: "ACTIVE",
            })
                .select("itemId stockSettings")
                .lean();

            const stocks = await Stock.find({
                storeId,
                isActive: true,
            })
                .select("itemId quantity reservedQty")
                .lean();

            const stockMap = new Map(
                stocks.map((row) => [
                    String(row.itemId),
                    row,
                ])
            );

            for (const config of configs) {
                const reorderLevel = Number(
                    config.stockSettings?.reorderLevel || 0
                );

                const minimumLevel = Number(
                    config.stockSettings?.minimumLevel || 0
                );

                const threshold = reorderLevel > 0
                    ? reorderLevel
                    : minimumLevel;

                if (threshold <= 0) continue;

                const stock = stockMap.get(String(config.itemId));
                const available = stock ? getAvailableQty(stock) : 0;

                if (available <= threshold) {
                    lowStockCount++;
                }
            }
        }

        return res.json({
            success: true,
            data: {
                store: {
                    _id: store._id,
                    name: store.name,
                    code: store.code,
                    type: store.type,
                },
                totalItems: summary.totalItems,
                totalQty: summary.totalQty,
                reservedQty: summary.reservedQty,
                availableQty: summary.availableQty,
                totalValue: summary.totalValue,
                lowStockCount,
                outOfStockCount: summary.outOfStockCount,
            },
        });
    } catch (error) {
        return sendError(res, error);
    }
};

/* =========================================
   3. STOCK MOVEMENT TREND
========================================= */

const getDashboardMovement = async (req, res) => {
    try {
        const { storeId, period } = req.query;

        await getSelectedStore(storeId, req.user);

        const { days, from, to } = getPeriod(period);

        const data = await Stock_Transaction.aggregate([
            {
                $match: {
                    storeId: new mongoose.Types.ObjectId(storeId),
                    date: {
                        $gte: from,
                        $lte: to,
                    },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: "%Y-%m-%d",
                            date: "$date",
                        },
                    },

                    stockIn: {
                        $sum: {
                            $cond: [
                                { $eq: ["$type", "IN"] },
                                "$quantity",
                                0,
                            ],
                        },
                    },

                    stockOut: {
                        $sum: {
                            $cond: [
                                { $eq: ["$type", "OUT"] },
                                "$quantity",
                                0,
                            ],
                        },
                    },

                    consumed: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$type", "OUT"] },
                                        { $eq: ["$source", "CONSUMPTION"] },
                                    ],
                                },
                                "$quantity",
                                0,
                            ],
                        },
                    },
                },
            },
            { $sort: { _id: 1 } },
            {
                $project: {
                    _id: 0,
                    date: "$_id",
                    stockIn: 1,
                    stockOut: 1,
                    consumed: 1,
                },
            },
        ]);

        return res.json({
            success: true,
            data: {
                period: days,
                from,
                to,
                movement: data,
            },
        });
    } catch (error) {
        return sendError(res, error);
    }
};

/* =========================================
   4. LOW STOCK ITEMS
========================================= */



const getDashboardLowStock = async (req, res) => {
    try {
        const { storeId } = req.query;

        const store = await getSelectedStore(storeId, req.user);

        // Reorder settings are currently applicable only to warehouses.
        if (store.type !== "WAREHOUSE") {
            return res.json({
                success: true,
                data: [],
                message: "Reorder settings are not configured for site stores.",
            });
        }

        // Fetch only active warehouse configurations.
        const configs = await Warehouse_Item_Config.find({
            storeId: store._id,
            isActive: true,
            setupStatus: "ACTIVE",
        })
            .select("itemId stockSettings")
            .populate({
                path: "itemId",
                select: "name code unit procurementMode groupId",
                match: {
                    procurementMode: {
                        $in: ["STORE_STOCK", "BOTH"],
                    },
                    isActive: true,
                    affectsInventory: true,
                },
                populate: {
                    path: "groupId",
                    select: "name code",
                },
            })
            .lean();

        // Exclude direct procurement and inactive/non-inventory items.
        const eligibleConfigs = configs.filter(
            (config) => config.itemId
        );

        if (!eligibleConfigs.length) {
            return res.json({
                success: true,
                data: [],
            });
        }

        const itemIds = eligibleConfigs.map(
            (config) => config.itemId._id
        );

        const stocks = await Stock.find({
            storeId: store._id,
            itemId: { $in: itemIds },
            isActive: true,
        })
            .select("itemId quantity reservedQty")
            .lean();

        const stockMap = new Map(
            stocks.map((row) => [
                String(row.itemId),
                row,
            ])
        );

        const data = [];

        for (const config of eligibleConfigs) {
            const reorderLevel = Number(
                config.stockSettings?.reorderLevel || 0
            );

            const minimumLevel = Number(
                config.stockSettings?.minimumLevel || 0
            );

            const threshold =
                reorderLevel > 0
                    ? reorderLevel
                    : minimumLevel;

            // No configured reorder/minimum threshold.
            if (threshold <= 0) continue;

            const stock = stockMap.get(
                String(config.itemId._id)
            );

            const quantity = Number(stock?.quantity || 0);
            const reservedQty = Number(stock?.reservedQty || 0);

            const availableQty = Math.max(
                0,
                quantity - reservedQty
            );

            if (availableQty <= threshold) {
                data.push({
                    item: config.itemId,
                    quantity,
                    reservedQty,
                    availableQty,
                    reorderLevel,
                    minimumLevel,
                    threshold,
                    stockStatus:
                        availableQty <= 0
                            ? "OUT_OF_STOCK"
                            : "LOW_STOCK",
                });
            }
        }

        data.sort(
            (a, b) => a.availableQty - b.availableQty
        );

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};



/* =========================================
   5. TOP CONSUMED ITEMS
========================================= */

const getDashboardTopConsumed = async (req, res) => {
    try {
        const { storeId, period } = req.query;

        await getSelectedStore(storeId, req.user);

        const { days, from, to } = getPeriod(period);

        const data = await Stock_Transaction.aggregate([
            {
                $match: {
                    storeId: new mongoose.Types.ObjectId(storeId),
                    source: "CONSUMPTION",
                    type: "OUT",
                    date: {
                        $gte: from,
                        $lte: to,
                    },
                },
            },
            {
                $group: {
                    _id: "$itemId",
                    consumedQty: { $sum: "$quantity" },
                    consumedValue: { $sum: "$amount" },
                },
            },
            { $sort: { consumedQty: -1 } },
            { $limit: 10 },
            {
                $lookup: {
                    from: Item.collection.name,
                    localField: "_id",
                    foreignField: "_id",
                    as: "item",
                },
            },
            { $unwind: "$item" },
            {
                $project: {
                    _id: 1,
                    name: "$item.name",
                    code: "$item.code",
                    unit: "$item.unit",
                    consumedQty: 1,
                    consumedValue: 1,
                },
            },
        ]);

        return res.json({
            success: true,
            data: {
                period: days,
                items: data,
            },
        });
    } catch (error) {
        return sendError(res, error);
    }
};

/* =========================================
   6. RECENT TRANSACTIONS
========================================= */

const getDashboardRecentTransactions = async (req, res) => {
    try {
        const { storeId, limit } = req.query;

        await getSelectedStore(storeId, req.user);

        const safeLimit = Math.min(
            Math.max(Number(limit) || 10, 1),
            50
        );

        const data = await Stock_Transaction.find({
            storeId,
        })
            .populate("itemId", "name code unit")
            .populate("contraStoreId", "name code type")
            .sort({ date: -1, createdAt: -1 })
            .limit(safeLimit)
            .lean();

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

module.exports = {
    getDashboardStores,
    getDashboardSummary,
    getDashboardMovement,
    getDashboardLowStock,
    getDashboardTopConsumed,
    getDashboardRecentTransactions,
};
