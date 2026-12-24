
const {
    Store,
    Warehouse_Item_Config,
} = require("../../models/store.models");

const { Item } = require("../../models/stock.models");
const { Stock } = require("../../models/stock.models");
const BusinessUnit = require("../../models/businessunit.models");
const Employee = require("../../models/employee.models");
const { syncCostCenter } = require("../ERP/costcenter.service");

const ALLOWED_CREATE_ROLES = [
    "Ceo",
    "Company",
    "Account Head",
    "Accountant",
];

const ALLOWED_UPDATE_ROLES = [
    "Ceo",
    "Company",
    "Account Head",
    "Accountant",
];

const ALLOWED_DEACTIVATE_ROLES = [
    "Ceo",
    "Company",
    "Account Head",
    "Accountant",
];

// Common error helper
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate user's territory
const validateBusinessUnitAccess = (user, businessUnitId) => {
    if (!user.businessUnitId) {
        throw createError("User is not assigned to a Business Unit", 403);
    }

    if (
        String(user.businessUnitId) !== String(businessUnitId)
    ) {
        throw createError("You cannot access this Business Unit", 403);
    }
};

// Generate a unique store code
const generateStoreCode = async (businessUnit, city) => {
    const cityCode = (city || "NA")
        .replace(/[^a-zA-Z]/g, "")
        .substring(0, 3)
        .toUpperCase() || "NA";

    const prefix = `STR-${businessUnit.code}-${cityCode}`;

    let code = prefix;
    let counter = 1;

    while (await Store.exists({ code })) {
        code = `${prefix}-${counter}`;
        counter++;
    }

    return code;
};

// Create pending configurations for all inventory items
// when a new WAREHOUSE is created.
const createConfigsForWarehouse = async (store, user) => {
    if (store.type !== "WAREHOUSE") return;

    const itemFilter = {
        isActive: true,
    };

    const items = await Item.find(itemFilter)
        .select("_id")
        .lean();

    if (!items.length) return;

    const operations = items.map((item) => ({
        updateOne: {
            filter: {
                storeId: store._id,
                itemId: item._id,
            },
            update: {
                $setOnInsert: {
                    storeId: store._id,
                    itemId: item._id,
                    setupStatus: "PENDING",
                    isActive: true,
                    createdBy: user._id,
                },
            },
            upsert: true,
        },
    }));

    await Warehouse_Item_Config.bulkWrite(operations, {
        ordered: false,
    });
};

// CREATE STORE
const createStoreService = async (data, user) => {
    if (!ALLOWED_CREATE_ROLES.includes(user.department)) {
        throw createError("You are not authorised to create stores", 403);
    }

    const {
        businessUnitId,
        address,
        storeHead,
        storeIncharge,
        type,
        name,
    } = data;

    if (!businessUnitId) {
        throw createError("Business Unit is required");
    }

    if (!storeHead) {
        throw createError("Store Head is required");
    }

    if (!type || !["WAREHOUSE", "SITE"].includes(type)) {
        throw createError("Invalid store type");
    }

    validateBusinessUnitAccess(user, businessUnitId);

    const businessUnit = await BusinessUnit.findById(businessUnitId);

    if (!businessUnit) {
        throw createError("Invalid Business Unit");
    }

    if (
        user.companyId &&
        businessUnit.companyId &&
        String(user.companyId) !== String(businessUnit.companyId)
    ) {
        throw createError("Business Unit does not belong to your company", 403);
    }

    const employeeIds = [
        storeHead,
        ...(storeIncharge ? [storeIncharge] : []),
    ];

    const employees = await Employee.find({
        _id: { $in: employeeIds },
        companyId: user.companyId,
        businessUnitId,
    }).select("_id");

    if (employees.length !== new Set(employeeIds.map(String)).size) {
        throw createError(
            "Invalid employee or employee does not belong to this Business Unit"
        );
    }

    const city = address?.city || "NA";

    const finalName =
        name?.trim() || `${businessUnit.name} ${type} - ${city}`;

    const finalCode = await generateStoreCode(businessUnit, city);

    const store = await Store.create({
        name: finalName,
        code: finalCode,
        type,
        businessUnitId,
        companyId: user.companyId,
        address,
        storeHead,
        storeIncharge: storeIncharge || null,
    });

    // Create pending item configurations only for warehouses.
    if (store.type === "WAREHOUSE") {
        await createConfigsForWarehouse(store, user);
    }
    // Sync cost center using the actual store type.
    // Confirm that syncCostCenter supports both WAREHOUSE and SITE.
    try {
        const costCenter = await syncCostCenter(store, store.type);

        if (costCenter) {
            store.costCenterId = costCenter._id;
            await store.save();
        }
    } catch (error) {
        // Avoid silently hiding a failed cost-center integration.
        // The store already exists, so report the integration failure.
        error.message = `Store created, but cost center synchronization failed: ${error.message}`;
        error.storeCreated = true;
        throw error;
    }

    // IMPORTANT:
    // Do not create Stock records here.
    // Stock is created only when the first stock movement is posted.

    return store;
};

// GET STORES
const getStoresService = async (query, user) => {
    if (!user.businessUnitId) {
        throw createError("User is not assigned to a Business Unit", 403);
    }

    const filter = {
        companyId: user.companyId,
        businessUnitId: user.businessUnitId,
    };

    if (query.type) {
        if (!["WAREHOUSE", "SITE"].includes(query.type)) {
            throw createError("Invalid store type");
        }
        filter.type = query.type;
    }

    if (query.isActive !== undefined) {
        filter.isActive = query.isActive === "true";
    }

    return Store.find(filter)
        .populate("businessUnitId")
        .populate("storeHead storeIncharge")
        .select("_id name code type")
        .sort({ type: -1, name: 1})
        .lean();
};

// GET STORE BY ID
const getStoreByIdService = async (id, user) => {
    if (!user.businessUnitId) {
        throw createError("User is not assigned to a Business Unit", 403);
    }

    const store = await Store.findOne({
        _id: id,
        companyId: user.companyId,
        businessUnitId: user.businessUnitId,
    }).populate(
        "businessUnitId storeHead storeIncharge costCenterId companyId"
    );

    if (!store) {
        throw createError("Store not found or access denied", 404);
    }

    return store;
};

// UPDATE STORE
const updateStoreService = async (id, data, user) => {
    if (!ALLOWED_UPDATE_ROLES.includes(user.department)) {
        throw createError("You are not authorised to update stores", 403);
    }

    const store = await Store.findOne({
        _id: id,
        companyId: user.companyId,
        businessUnitId: user.businessUnitId,
    });

    if (!store) {
        throw createError("Store not found or access denied", 404);
    }

    // Only explicitly permitted fields can be updated.
    const editableFields = [
        "name",
        "address",
        "storeHead",
        "storeIncharge",
    ];

    editableFields.forEach((field) => {
        if (data[field] !== undefined) {
            store[field] = data[field];
        }
    });

    if (data.storeHead || data.storeIncharge) {
        const employeeIds = [
            store.storeHead,
            ...(store.storeIncharge ? [store.storeIncharge] : []),
        ];

        const employees = await Employee.find({
            _id: { $in: employeeIds },
        }).select("_id");

        if (employees.length !== new Set(employeeIds.map(String)).size) {
            throw createError("Invalid Store Head or Store Incharge");
        }
    }

    await store.save();

    return store;
};

// DEACTIVATE STORE
const deactivateStoreService = async (id, user) => {
    if (!ALLOWED_DEACTIVATE_ROLES.includes(user.department)) {
        throw createError("You are not authorised to deactivate stores", 403);
    }

    const store = await Store.findOne({
        _id: id,
        companyId: user.companyId,
        businessUnitId: user.businessUnitId,
    });

    if (!store) {
        throw createError("Store not found or access denied", 404);
    }

    const hasStock = await Stock.exists({
        storeId: store._id,
        $or: [
            { quantity: { $gt: 0 } },
            { reservedQty: { $gt: 0 } },
        ],
    });

    if (hasStock) {
        throw createError(
            "Cannot deactivate store while stock or reserved quantity exists"
        );
    }

    store.isActive = false;
    await store.save();

    return true;
};

module.exports = {
    createStoreService,
    getStoresService,
    getStoreByIdService,
    updateStoreService,
    deactivateStoreService,
};
