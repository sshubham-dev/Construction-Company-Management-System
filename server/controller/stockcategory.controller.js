const stockCategoryService = require("../services/Inventory/stockcategory.service");

const sendError = (res, error) => {
    return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message || "Something went wrong.",
    });
};

const createCategory = async (req, res) => {
    try {
console.log("Creating category with data:", req.body); // Debugging line
        const data = await stockCategoryService.createCategory(req.body);

        return res.status(201).json({
            success: true,
            message: "Category created successfully.",
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const getAllCategories = async (req, res) => {
    try {
        const data = await stockCategoryService.getAllCategories(req.query);

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

const getCategoryTree = async (req, res) => {
    try {
        const data = await stockCategoryService.getCategoryTree();

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

const getCategoryById = async (req, res) => {
    try {
        const data = await stockCategoryService.getCategoryById(req.params.id);

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

const updateCategory = async (req, res) => {
    try {
        const data = await stockCategoryService.updateCategory(
            req.params.id,
            req.body
        );

        return res.json({
            success: true,
            message: "Category updated successfully.",
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const deleteCategory = async (req, res) => {
    try {
        await stockCategoryService.deactivateCategory(req.params.id);

        return res.json({
            success: true,
            message: "Category deactivated successfully.",
        });
    } catch (error) {
        return sendError(res, error);
    }
};

module.exports = {
    createCategory,
    getAllCategories,
    getCategoryTree,
    getCategoryById,
    updateCategory,
    deleteCategory,
};