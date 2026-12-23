
require("dotenv").config();
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const service = require("../services/Inventory/warehouseItemConfig.service");

const {
    Item,
    Stock,
    Stock_Transaction,
    Stock_Group,
    Stock_Category,
} = require("../models/stock.models");

const {
    Store,
    Warehouse_Item_Config,
} = require("../models/store.models");

const MONGO_URI = process.env.TEST_MONGODB_URI;

const objectId = () => new mongoose.Types.ObjectId();

let user;
let warehouse;
let group;
let category;
let createdIds = {
    itemIds: [],
    configIds: [],
};

const makeItem = async (name, code) => {
    const item = await Item.create({
        name,
        code,
        unit: "bag",
        groupId: group._id,
        categoryId: category._id,
        itemType: "INVENTORY",
        procurementMode: "STORE_STOCK",
        affectsInventory: true,
        isActive: true,
    });

    createdIds.itemIds.push(item._id);
    return item;
};

const getConfig = (itemId) =>
    Warehouse_Item_Config.findOne({
        storeId: warehouse._id,
        itemId,
    });

const getStock = (itemId) =>
    Stock.findOne({
        storeId: warehouse._id,
        itemId,
    });

const saveOpeningDraft = (itemId, quantity) =>
    service.updateWarehouseItemConfig(
        warehouse._id,
        itemId,
        {
            openingStock: { quantity },
        },
        user
    );

const publish = (itemId) =>
    service.completeWarehouseConfigs(
        warehouse._id,
        [itemId],
        user
    );

before(async () => {
    if (!MONGO_URI) {
        throw new Error(
            "Set TEST_MONGODB_URI before running integration tests."
        );
    }

    await mongoose.connect(MONGO_URI);

    user = {
        _id: objectId(),
        businessUnitId: objectId(),
    };

    group = await Stock_Group.create({
        name: `TEST GROUP ${Date.now()}`,
        code: `TG${Date.now()}`,
    });

    category = await Stock_Category.create({
        name: `TEST CATEGORY ${Date.now()}`,
        code: `TC${Date.now()}`,
        groupId: group._id,
    });

    warehouse = await Store.create({
        name: `TEST WAREHOUSE ${Date.now()}`,
        code: `TW${Date.now()}`,
        type: "WAREHOUSE",
        businessUnitId: user.businessUnitId,
        storeHead: user._id,
        isActive: true,
    });
});

after(async () => {
    if (warehouse) {
        await Stock_Transaction.deleteMany({
            storeId: warehouse._id,
        });

        await Stock.deleteMany({
            storeId: warehouse._id,
        });

        await Warehouse_Item_Config.deleteMany({
            storeId: warehouse._id,
        });

        await Store.deleteOne({ _id: warehouse._id });
    }

    if (createdIds.itemIds.length) {
        await Item.deleteMany({
            _id: { $in: createdIds.itemIds },
        });
    }

    if (category) {
        await Stock_Category.deleteOne({ _id: category._id });
    }

    if (group) {
        await Stock_Group.deleteOne({ _id: group._id });
    }

    await mongoose.disconnect();
});

test("opening stock draft is saved and persists", async () => {
    const item = await makeItem("TEST CEMENT", `CEM${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 100);

    const config = await getConfig(item._id);

    assert.equal(config.openingStock.quantity, 100);
    assert.equal(config.openingStock.status, "DRAFT");
});

test("opening stock draft can be edited before publishing", async () => {
    const item = await makeItem("TEST STEEL", `STL${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 50);
    await saveOpeningDraft(item._id, 120);

    const config = await getConfig(item._id);

    assert.equal(config.openingStock.quantity, 120);
    assert.equal(config.openingStock.status, "DRAFT");
});

test("publishing posts opening quantity and creates one transaction", async () => {
    const item = await makeItem("TEST BRICKS", `BRK${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await service.updateWarehouseItemConfig(
        warehouse._id,
        item._id,
        {
            pricing: {
                defaultPurchaseRate: 400,
            },
            openingStock: {
                quantity: 120,
            },
        },
        user
    );

    await publish(item._id);

    const config = await getConfig(item._id);
    const stock = await getStock(item._id);

    const transactions = await Stock_Transaction.find({
        storeId: warehouse._id,
        itemId: item._id,
        source: "OPENING",
    });

    assert.equal(config.openingStock.status, "POSTED");
    assert.equal(stock.quantity, 120);
    assert.equal(stock.stockValue, 48000);
    assert.equal(transactions.length, 1);
});

test("opening stock without configured rate has zero opening value", async () => {
    const item = await makeItem("TEST SAND", `SND${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 25);
    await publish(item._id);

    const stock = await getStock(item._id);

    assert.equal(stock.quantity, 25);
    assert.equal(stock.stockValue, 0);
    assert.equal(stock.avgRate, 0);
});

test("zero opening quantity is posted without a transaction", async () => {
    const item = await makeItem("TEST ZERO", `ZER${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 0);
    await publish(item._id);

    const config = await getConfig(item._id);

    const transactions = await Stock_Transaction.countDocuments({
        storeId: warehouse._id,
        itemId: item._id,
        source: "OPENING",
    });

    assert.equal(config.openingStock.status, "POSTED");
    assert.equal(transactions, 0);
});

test("posted opening stock cannot be edited", async () => {
    const item = await makeItem("TEST LOCK", `LCK${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 10);
    await publish(item._id);

    await assert.rejects(
        () => saveOpeningDraft(item._id, 20),
        /already been posted/
    );
});

test("publishing twice does not create duplicate opening transaction", async () => {
    const item = await makeItem("TEST DUPLICATE", `DUP${Date.now()}`);

    await service.generateWarehouseConfigs(
        warehouse._id,
        [item._id],
        user
    );

    await saveOpeningDraft(item._id, 15);
    await publish(item._id);

    const quantityAfterFirstPublish =
        (await getStock(item._id)).quantity;

    await publish(item._id);

    const quantityAfterSecondPublish =
        (await getStock(item._id)).quantity;

    const transactionCount =
        await Stock_Transaction.countDocuments({
            storeId: warehouse._id,
            itemId: item._id,
            source: "OPENING",
        });

    assert.equal(quantityAfterFirstPublish, 15);
    assert.equal(quantityAfterSecondPublish, 15);
    assert.equal(transactionCount, 1);
});
