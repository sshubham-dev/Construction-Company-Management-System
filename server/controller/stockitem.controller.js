const stockItemService = require("../services/Inventory/stockitem.service");

const sendError = (res, error) => {
    return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message || "Something went wrong.",
    });
};

const createStockItem = async (req, res) => {
    try {
        const data = await stockItemService.createStockItem(
            req.body,
            req.user
        );

        return res.status(201).json({
            success: true,
            message: "Stock item created successfully.",
            data,
        });
    } catch (error) {
        console.error("Create stock item error:", error);
        return sendError(res, error);
    }
};

const getStockItems = async (req, res) => {
    try {
        const data = await stockItemService.getStockItems(req.query);

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const getStockItemById = async (req, res) => {
    try {
        const data = await stockItemService.getStockItemById(req.params.id);

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const updateStockItem = async (req, res) => {
    try {
        const data = await stockItemService.updateStockItem(
            req.params.id,
            req.body,
            req.user
        );

        return res.json({
            success: true,
            message: "Stock item updated successfully.",
            data,
        });
    } catch (error) {
        console.error("Update stock item error:", error);
        return sendError(res, error);
    }
};

const deleteStockItem = async (req, res) => {
    try {
        await stockItemService.deactivateStockItem(req.params.id);

        return res.json({
            success: true,
            message: "Stock item deactivated successfully.",
        });
    } catch (error) {
        return sendError(res, error);
    }
};

module.exports = {
    createStockItem,
    getStockItems,
    getStockItemById,
    updateStockItem,
    deleteStockItem,
};