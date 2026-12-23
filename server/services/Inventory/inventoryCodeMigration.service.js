
const mongoose = require("mongoose");

const {
    Stock_Group,
    Stock_Category,
    Item,
} = require("../../models/stock.models");

const {
    Inventory_Counter,
} = require("../../models/store.models");

const generateBaseCode = (name) => {
    const words = name
        .trim()
        .toUpperCase()
        .split(/[^A-Z0-9]+/)
        .filter(Boolean);

    if (!words.length) {
        throw new Error(`Cannot generate code for: ${name}`);
    }

    if (words.length === 1) {
        return words[0].slice(0, 3);
    }

    return words.map(word => word[0]).join("").slice(0, 3);
};

const getUniqueCode = (baseCode, usedCodes) => {
    let code = baseCode;
    let suffix = 2;

    while (usedCodes.has(code)) {
        code = `${baseCode}${suffix}`;
        suffix++;
    }

    usedCodes.add(code);
    return code;
};

const migrateInventoryCodes = async ({ dryRun = true } = {}) => {
    const session = await mongoose.startSession();

    try {
        let result = {};

        await session.withTransaction(async () => {
            // 1. Fetch existing records in a predictable order
            const groups = await Stock_Group.find({})
                .sort({ createdAt: 1, _id: 1 })
                .session(session);

            const categories = await Stock_Category.find({})
                .sort({ createdAt: 1, _id: 1 })
                .session(session);

            const items = await Item.find({})
                .sort({ createdAt: 1, _id: 1 })
                .session(session);

            // 2. Generate Group codes
            const usedGroupCodes = new Set();
            const groupCodeMap = new Map();

            const groupUpdates = groups.map(group => {
                const code = getUniqueCode(
                    generateBaseCode(group.name),
                    usedGroupCodes
                );

                groupCodeMap.set(group._id.toString(), code);

                return {
                    updateOne: {
                        filter: { _id: group._id },
                        update: { $set: { code } },
                    },
                };
            });

            // 3. Generate Category codes, unique within each Group
            const usedCategoryCodes = new Map();
            const categoryCodeMap = new Map();

            const categoryUpdates = categories.map(category => {
                if (!category.groupId) {
                    throw new Error(
                        `Category "${category.name}" (${category._id}) has no groupId. Please assign it to a Group before migration.`
                    );
                }

                const groupId = category.groupId.toString();

                if (!groupCodeMap.has(groupId)) {
                    throw new Error(
                        `Group not found for category "${category.name}" (${category._id}). Group ID: ${groupId}`
                    );
                }

                if (!usedCategoryCodes.has(groupId)) {
                    usedCategoryCodes.set(groupId, new Set());
                }

                const usedCodes = usedCategoryCodes.get(groupId);

                const code = getUniqueCode(
                    generateBaseCode(category.name),
                    usedCodes
                );

                categoryCodeMap.set(category._id.toString(), code);

                return {
                    updateOne: {
                        filter: { _id: category._id },
                        update: { $set: { code } },
                    },
                };
            });

            // 4. Generate Item codes and sequences
            const sequenceMap = new Map();
            const itemUpdates = [];

            for (const item of items) {
                const groupId = item.groupId.toString();
                const categoryId = item.categoryId.toString();

                const groupCode = groupCodeMap.get(groupId);
                const categoryCode = categoryCodeMap.get(categoryId);

                if (!groupCode || !categoryCode) {
                    throw new Error(
                        `Missing Group or Category for item: ${item.name}`
                    );
                }

                const counterKey = `ITEM:${groupId}:${categoryId}`;
                const nextSequence = (sequenceMap.get(counterKey) || 0) + 1;

                sequenceMap.set(counterKey, nextSequence);

                const code =
                    `${groupCode}-${categoryCode}-${String(nextSequence).padStart(4, "0")}`;

                itemUpdates.push({
                    updateOne: {
                        filter: { _id: item._id },
                        update: { $set: { code } },
                    },
                });
            }

            result = {
                groups: groups.length,
                categories: categories.length,
                items: items.length,
                counters: Object.fromEntries(sequenceMap),
                preview: {
                    groups: groupUpdates.length,
                    categories: categoryUpdates.length,
                    items: itemUpdates.length,
                },
            };

            // Dry run: calculate everything, change nothing
            if (dryRun) return;

            // 5. First temporarily replace existing codes.
            // This prevents collisions with old codes during conversion.
            await Stock_Group.bulkWrite(
                groups.map(group => ({
                    updateOne: {
                        filter: { _id: group._id },
                        update: {
                            $set: { code: `MIG-GRP-${group._id}` },
                        },
                    },
                })),
                { session }
            );

            await Stock_Category.bulkWrite(
                categories.map(category => ({
                    updateOne: {
                        filter: { _id: category._id },
                        update: {
                            $set: { code: `MIG-CAT-${category._id}` },
                        },
                    },
                })),
                { session }
            );

            await Item.bulkWrite(
                items.map(item => ({
                    updateOne: {
                        filter: { _id: item._id },
                        update: {
                            $set: { code: `MIG-ITM-${item._id}` },
                        },
                    },
                })),
                { session }
            );

            // 6. Apply the final generated codes
            if (groupUpdates.length) {
                await Stock_Group.bulkWrite(groupUpdates, { session });
            }

            if (categoryUpdates.length) {
                await Stock_Category.bulkWrite(categoryUpdates, { session });
            }

            if (itemUpdates.length) {
                await Item.bulkWrite(itemUpdates, { session });
            }

            // 7. Initialize counters for future item creation
            for (const [key, sequence] of sequenceMap.entries()) {
                await Inventory_Counter.updateOne(
                    { key },
                    { $max: { sequence } },
                    { upsert: true, session }
                );
            }
        });

        return {
            success: true,
            dryRun,
            message: dryRun
                ? "Preview completed. No database records were changed."
                : "Inventory codes migrated successfully.",
            data: result,
        };
    } finally {
        await session.endSession();
    }
};

module.exports = {
    migrateInventoryCodes,
};
