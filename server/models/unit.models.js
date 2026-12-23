const mongoose = require("mongoose");


const stockUnitSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },

        symbol: {
            type: String,
            required: true,
            trim: true,
        },

        unitType: {
            type: String,
            enum: [
                "QUANTITY",
                "WEIGHT",
                "LENGTH",
                "AREA",
                "VOLUME",
                "TIME",
            ],
            required: true,
        },

        description: {
            type: String,
            trim: true,
        },

        isActive: {
            type: Boolean,
            default: true,
        },
    },
    { timestamps: true },
);

stockUnitSchema.index(
    { symbol: 1 },
    { unique: true },
);


const stockUnitConversionSchema = new mongoose.Schema(
    {
        fromUnitId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Stock_Unit",
            required: true,
        },

        toUnitId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Stock_Unit",
            required: true,
        },

        conversionFactor: {
            type: Number,
            required: true,
            min: 0.000001,
        },

        description: {
            type: String,
            trim: true,
        },

        isActive: {
            type: Boolean,
            default: true,
        },
    },
    { timestamps: true },
);

stockUnitConversionSchema.index(
    { fromUnitId: 1, toUnitId: 1 },
    { unique: true },
);

const StockUnit = mongoose.model("Stock_Unit", stockUnitSchema);
const StockUnitConversion = mongoose.model("Stock_Unit_Conversion", stockUnitConversionSchema);

module.exports = {
    StockUnit,
    StockUnitConversion
};