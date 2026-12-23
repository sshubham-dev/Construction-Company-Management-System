
const {
    Stock_Category,
    Stock_Group,
    Item,
} = require("../../models/stock.models");
const mongoose = require("mongoose");

const {
    generateUniqueCategoryCode,
    syncCategoryItemCodes,
} = require("./inventoryCode.service");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalizeName = (value) => value?.trim();

const validateGroup = async (groupId, session) => {
    if (!groupId) {
        throw createError("Stock group is required.");
    }

    const query = Stock_Group.findOne({
        _id: groupId,
        isActive: true,
    });

    if (session) query.session(session);

    const group = await query;

    if (!group) {
        throw createError("Invalid or inactive stock group.");
    }

    return group;
};

const checkDuplicateName = async ({
    name,
    groupId,
    excludeId,
}) => {
    const filter = {
        name: {
            $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            $options: "i",
        },
        groupId,
    };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    const exists = await Stock_Category.findOne(filter);

    if (exists) {
        throw createError(
            "This category already exists in the selected group."
        );
    }
};

const createCategory = async (req) => {
    try {
        console.log("Creating category with data:", req.body); // Debugging line
        const { name, groupId, description } = req.body;

        if (!name?.trim()) {
            throw new Error("Category name is required");
        }

        if (!groupId) {
            throw new Error("Group is required");
        }

        const normalizedName = name.trim();

        const parent = await Stock_Group.findById(groupId);

        if (!parent || !parent.isActive) {
            throw new Error("Invalid or inactive Group");
        }

        const exists = await Stock_Category.findOne({
            name: normalizedName,
            groupId,
        });

        if (exists) {
            throw new Error("Category already exists in this Group");
        }

        // Automatically generate code
        const code = await generateUniqueCategoryCode(
            normalizedName,
            groupId
        );

        const category = await Stock_Category.create({
            name: normalizedName,
            code,
            groupId,
            description,
            createdBy: req.user?._id,
            isActive: true,
        });

        return {
            success: true,
            message: "Category created successfully",
            data: category,
        };
    } catch (err) {
        console.error(err);

        return {
            success: false,
            message: err.message,
        };
    }
};

const getAllCategories = async (filters = {}) => {
    const query = { isActive: true };

    if (filters.groupId) {
        query.groupId = filters.groupId;
    }

    return Stock_Category.find(query)
        .populate(
            "groupId",
            "name code affectsInventory isConsumable isAsset"
        )
        .sort({ name: 1 })
        .lean();
};

const getCategoryTree = async () => {
    const [groups, categories] = await Promise.all([
        Stock_Group.find({ isActive: true })
            .select("name code affectsInventory isConsumable isAsset")
            .sort({ name: 1 })
            .lean(),

        Stock_Category.find({ isActive: true })
            .sort({ name: 1 })
            .lean(),
    ]);

    const categoriesByGroup = new Map();

    for (const category of categories) {
        const key = String(category.groupId);

        if (!categoriesByGroup.has(key)) {
            categoriesByGroup.set(key, []);
        }

        categoriesByGroup.get(key).push(category);
    }

    return groups.map((group) => ({
        ...group,
        categories: categoriesByGroup.get(String(group._id)) || [],
    }));
};

const getCategoryById = async (id) => {
    const category = await Stock_Category.findById(id)
        .populate(
            "groupId",
            "name code affectsInventory isConsumable isAsset"
        )
        .lean();

    if (!category) {
        throw createError("Category not found.", 404);
    }

    return category;
};

const updateCategory = async (id, data) => {
    if (data.code !== undefined) {
        throw createError("Category code cannot be changed manually.");
    }

    const session = await mongoose.startSession();

    try {
        let updatedCategory;

        await session.withTransaction(async () => {
            const category = await Stock_Category.findById(id)
                .session(session);

            if (!category) {
                throw createError("Category not found.", 404);
            }

            const nextName =
                data.name !== undefined
                    ? normalizeName(data.name)
                    : category.name;

            if (!nextName) {
                throw createError("Category name cannot be empty.");
            }

            const nextGroupId =
                data.groupId !== undefined
                    ? data.groupId
                    : category.groupId;

            const group = await validateGroup(nextGroupId, session);

            const nameChanged = nextName !== category.name;

            const groupChanged =
                String(nextGroupId) !== String(category.groupId);

            if (nameChanged || groupChanged) {
                await checkDuplicateName({
                    name: nextName,
                    groupId: group._id,
                    excludeId: category._id,
                });
            }

            const description =
                data.description !== undefined
                    ? data.description?.trim()
                    : category.description;

            const isActive =
                data.isActive !== undefined
                    ? data.isActive
                    : category.isActive;

            const classificationChanged =
                nameChanged || groupChanged;

            if (classificationChanged) {
                category.code = await generateUniqueCategoryCode(
                    nextName,
                    group._id,
                    category._id,
                    session
                );
            }

            category.name = nextName;
            category.groupId = group._id;
            category.description = description;
            category.isActive = isActive;

            await category.save({ session });

            if (classificationChanged) {
                await syncCategoryItemCodes({
                    categoryId: category._id,
                    groupId: group._id,
                    groupCode: group.code,
                    categoryCode: category.code,
                    session,
                });
            }

            updatedCategory = category;
        });

        return updatedCategory;
    } finally {
        await session.endSession();
    }
};

const deactivateCategory = async (id) => {
    const category = await Stock_Category.findById(id);

    if (!category) {
        throw createError("Category not found.", 404);
    }

    const used = await Item.exists({
        categoryId: category._id,
    });

    if (used) {
        throw createError(
            "This category is assigned to items and cannot be deactivated."
        );
    }

    category.isActive = false;
    await category.save();

    return category;
};

module.exports = {
    createCategory,
    getAllCategories,
    getCategoryTree,
    getCategoryById,
    updateCategory,
    deactivateCategory,
};
