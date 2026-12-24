
const stockUnitService = require("../services/Inventory/stockunit.service");

/* =====================================
   CREATE UNIT
===================================== */

const createUnit = async (req, res) => {
    try {
        const unit = await stockUnitService.createUnit(
            req.body,
            req.user
        );

        return res.status(201).json({
            success: true,
            message: "Unit created successfully.",
            data: unit,
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message,
        });
    }
};

/* =====================================
   GET UNITS
===================================== */

const getUnits = async (req, res) => {
    try {
        const units = await stockUnitService.getUnits(req.query);

        return res.status(200).json({
            success: true,
            data: units,
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message,
        });
    }
};

/* =====================================
   GET UNIT BY ID
===================================== */

const getUnitById = async (req, res) => {
    try {
        const unit = await stockUnitService.getUnitById(
            req.params.id
        );

        return res.status(200).json({
            success: true,
            data: unit,
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message,
        });
    }
};

/* =====================================
   UPDATE UNIT
===================================== */

const updateUnit = async (req, res) => {
    try {
        const unit = await stockUnitService.updateUnit(
            req.params.id,
            req.body,
            req.user
        );

        return res.status(200).json({
            success: true,
            message: "Unit updated successfully.",
            data: unit,
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message,
        });
    }
};

/* =====================================
   DEACTIVATE UNIT
===================================== */

const deactivateUnit = async (req, res) => {
    try {
        const unit = await stockUnitService.deactivateUnit(
            req.params.id,
            req.user
        );

        return res.status(200).json({
            success: true,
            message: "Unit deactivated successfully.",
            data: unit,
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message,
        });
    }
};

module.exports = {
    createUnit,
    getUnits,
    getUnitById,
    updateUnit,
    deactivateUnit,
};
