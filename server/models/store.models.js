const mongoose = require("mongoose");

const storeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },

    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      unique: true,
      index: true,
    },

    type: {
      type: String,
      enum: ["WAREHOUSE", "SITE"],
      required: true,
      index: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      index: true,
    },

    // BusinessUnit represents the territory
    businessUnitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BusinessUnit",
      required: true,
      index: true,
    },

    costCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CostCenter",
      default: null,
    },

    address: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
    },

    contactPerson: {
      name: { type: String, trim: true },
      phone: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },

    storeHead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    storeIncharge: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    storeHelper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Controls participation in stock transfers
    allowTransfers: {
      type: Boolean,
      default: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

storeSchema.index({
  businessUnitId: 1,
  companyId: 1,
  type: 1,
  isActive: 1,
});


const warehouseItemConfigSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },

    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
      index: true,
    },

    pricing: {
      defaultPurchaseRate: { type: Number, default: 0, min: 0 },
      lastPurchaseRate: { type: Number, default: 0, min: 0 },
      approvedAveragePurchaseRate: { type: Number, default: 0, min: 0 },
      issueRate: { type: Number, default: 0, min: 0 },
      marginType: {
        type: String,
        enum: ["FIXED", "PERCENTAGE"],
        default: "FIXED",
      },
      marginValue: { type: Number, default: 0, min: 0 },
      lastPriceUpdatedAt: { type: Date, default: null },
    },

    stockSettings: {
      minimumLevel: { type: Number, default: 0, min: 0 },
      maximumLevel: { type: Number, default: 0, min: 0 },
      reorderLevel: { type: Number, default: 0, min: 0 },
      reorderQuantity: { type: Number, default: 0, min: 0 },
    },

    setupStatus: {
      type: String,
      enum: ["PENDING", "DRAFT", "ACTIVE"],
      default: "PENDING",
      index: true,
    },

    openingStock: {
      quantity: {
        type: Number,
        default: 0,
        min: 0
      },
      status: {
        type: String,
        enum: ["NOT_ENTERED", "DRAFT", "POSTED"],
        default: "NOT_ENTERED"
      },
      updatedAt: Date,
      updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      },
      postedAt: Date,
      postedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    },

    isActive: { type: Boolean, default: true, index: true },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

warehouseItemConfigSchema.index(
  { storeId: 1, itemId: 1 },
  { unique: true }
);


const inventoryCounterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sequence: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);



const storeTransferRequestSchema = new mongoose.Schema(
  {
    transferNo: {
      type: String,
      required: true,
      unique: true,
    },

    fromStoreId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
    },

    toStoreId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
    },

    items: [
      {
        itemId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Item",
          required: true,
        },
        quantity: {
          type: Number,
          required: true,
        },
        rate: Number,
      },
    ],

    status: {
      type: String,
      enum: ["DRAFT", "PENDING", "APPROVED", "REJECTED", "COMPLETED"],
      default: "DRAFT",
      index: true,
    },

    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    approvedAt: Date,
    rejectedReason: String,

    narration: String,
  },
  { timestamps: true }
);


const Store = mongoose.model("Store", storeSchema);
const Store_Transfer = mongoose.model(
  "Store_Transfer",
  storeTransferRequestSchema
);
const Warehouse_Item_Config = mongoose.model(
  "Warehouse_Item_Config",
  warehouseItemConfigSchema
);
const Inventory_Counter = mongoose.model(
  "Inventory_Counter",
  inventoryCounterSchema
);


module.exports = {
  Store,
  Store_Transfer,
  Warehouse_Item_Config,
  Inventory_Counter
};
