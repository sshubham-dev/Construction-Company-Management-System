const stockGroupService = require("../services/Inventory/stockgroup.service");

const sendError = (res, error) => {
    return res.status(error.statusCode || 400).json({
        success: false,
        message: error.message || "Something went wrong.",
    });
};

const createStockGroup = async (req, res) => {
    try {
        const data = await stockGroupService.createStockGroup(req.body);

        return res.status(201).json({
            success: true,
            message: "Stock group created successfully.",
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const getStockGroups = async (req, res) => {
    try {
        const data = await stockGroupService.getStockGroups();

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

const getStockGroupById = async (req, res) => {
    try {
        const data = await stockGroupService.getStockGroupById(req.params.id);

        return res.json({ success: true, data });
    } catch (error) {
        return sendError(res, error);
    }
};

const updateStockGroup = async (req, res) => {
    try {
        const data = await stockGroupService.updateStockGroup(
            req.params.id,
            req.body
        );

        return res.json({
            success: true,
            message: "Stock group updated successfully.",
            data,
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const deleteStockGroup = async (req, res) => {
    try {
        await stockGroupService.deactivateStockGroup(req.params.id);

        return res.json({
            success: true,
            message: "Stock group deactivated successfully.",
        });
    } catch (error) {
        return sendError(res, error);
    }
};

module.exports = {
    createStockGroup,
    getStockGroups,
    getStockGroupById,
    updateStockGroup,
    deleteStockGroup,
};