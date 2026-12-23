
const {
    Stock_Group,
    Stock_Category,
    Item,
} = require("../../models/stock.models");

const { Inventory_Counter } = require("../../models/store.models");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Hardware -> HAR
// Building Materials -> BM
const generateBaseCode = (name) => {
    const words = name
        .trim()
        .toUpperCase()
        .split(/[^A-Z0-9]+/)
        .filter(Boolean);

    if (!words.length) {
        throw createError("Unable to generate code from name.");
    }

    if (words.length === 1) {
        return words[0].slice(0, 3);
    }

    return words.map(word => word[0]).join("").slice(0, 3);
};

const getUniqueCode = async ({
    Model,
    name,
    filter = {},
    excludeId,
    session,
}) => {
    const baseCode = generateBaseCode(name);

    for (let i = 0; i < 1000; i++) {
        const candidate =
            i === 0 ? baseCode : `${baseCode}${i + 1}`;

        const queryFilter = {
            ...filter,
            code: candidate,
        };

        if (excludeId) {
            queryFilter._id = { $ne: excludeId };
        }

        let query = Model.exists(queryFilter);

        if (session) query = query.session(session);

        const exists = await query;

        if (!exists) return candidate;
    }

    throw createError("Unable to generate a unique code.", 409);
};

const generateUniqueGroupCode = async (
    name,
    excludeId,
    session
) => {
    return getUniqueCode({
        Model: Stock_Group,
        name,
        excludeId,
        session,
    });
};

const generateUniqueCategoryCode = async (
    name,
    groupId,
    excludeId,
    session
) => {
    return getUniqueCode({
        Model: Stock_Category,
        name,
        filter: { groupId },
        excludeId,
        session,
    });
};

// Extract the existing four-digit sequence.
// Example: HAR-TOO-0012 -> 12
const getItemSequence = (code) => {
    const match = String(code || "").match(/-(\d{4})$/);

    if (!match) {
        throw createError(
            `Invalid existing Item code "${code}". Cannot preserve its sequence.`
        );
    }

    return Number(match[1]);
};

const buildItemCode = (groupCode, categoryCode, sequence) => {
    if (sequence < 1 || sequence > 9999) {
        throw createError("Item code sequence must be between 0001 and 9999.");
    }

    return [
        groupCode.trim().toUpperCase(),
        categoryCode.trim().toUpperCase(),
        String(sequence).padStart(4, "0"),
    ].join("-");
};

// Used when creating an Item or moving it to another classification.
const generateItemCode = async ({
    group,
    category,
    session,
}) => {
    const counterKey = `ITEM:${group._id}:${category._id}`;

    for (let attempt = 0; attempt < 10000; attempt++) {
        const counter = await Inventory_Counter.findOneAndUpdate(
            { key: counterKey },
            {
                $inc: { sequence: 1 },
                $setOnInsert: { key: counterKey },
            },
            {
                returnDocument: "after",
                upsert: true,
                setDefaultsOnInsert: true,
                session,
            }
        );

        if (!counter || counter.sequence > 9999) {
            throw createError(
                "Item code sequence limit reached for this category."
            );
        }

        const code = buildItemCode(
            group.code,
            category.code,
            counter.sequence
        );

        const existing = await Item.exists({ code }).session(session);

        if (!existing) return code;
    }

    throw createError(
        "Unable to generate a unique Item code.",
        409
    );
};

// Used when a Group code changes.
// Preserve each Item's existing sequence.
const syncGroupItemCodes = async ({
    groupId,
    groupCode,
    session,
}) => {
    const items = await Item.find({ groupId })
        .select("_id code categoryId")
        .session(session)
        .lean();

    if (!items.length) return;

    const categoryIds = [
        ...new Set(items.map(item => String(item.categoryId))),
    ];

    const categories = await Stock_Category.find({
        _id: { $in: categoryIds },
    })
        .select("_id code")
        .session(session)
        .lean();

    const categoryMap = new Map(
        categories.map(category => [
            String(category._id),
            category,
        ])
    );

    const operations = items.map(item => {
        const category = categoryMap.get(String(item.categoryId));

        if (!category?.code) {
            throw createError(
                `Category code missing for Item "${item.name || item._id}".`
            );
        }

        const sequence = getItemSequence(item.code);

        return {
            updateOne: {
                filter: { _id: item._id },
                update: {
                    $set: {
                        code: buildItemCode(
                            groupCode,
                            category.code,
                            sequence
                        ),
                    },
                },
            },
        };
    });

    await Item.bulkWrite(operations, {
        ordered: true,
        session,
    });
};

// Used when a Category code changes or the Category moves to another Group.
// All its Items move with it. Existing sequences are preserved.
const syncCategoryItemCodes = async ({
    categoryId,
    groupId,
    groupCode,
    categoryCode,
    session,
}) => {
    const items = await Item.find({ categoryId })
        .select("_id code")
        .session(session)
        .lean();

    if (!items.length) return;

    let maxSequence = 0;

    const operations = items.map(item => {
        const sequence = getItemSequence(item.code);

        maxSequence = Math.max(maxSequence, sequence);

        return {
            updateOne: {
                filter: { _id: item._id },
                update: {
                    $set: {
                        groupId,
                        code: buildItemCode(
                            groupCode,
                            categoryCode,
                            sequence
                        ),
                    },
                },
            },
        };
    });

    await Item.bulkWrite(operations, {
        ordered: true,
        session,
    });

    // Ensure future Items continue after the highest existing sequence.
    if (maxSequence > 0) {
        const counterKey = `ITEM:${groupId}:${categoryId}`;

        await Inventory_Counter.updateOne(
            { key: counterKey },
            {
                $max: { sequence: maxSequence },
                $setOnInsert: { key: counterKey },
            },
            {
                upsert: true,
                session,
            }
        );
    }
};

module.exports = {
    generateUniqueGroupCode,
    generateUniqueCategoryCode,
    generateItemCode,
    syncGroupItemCodes,
    syncCategoryItemCodes,
};
