const mongoose = require("mongoose");

const stockCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Stock_Group",
      required: true,
      index: true,
    },

    code: {
      type: String,
      uppercase: true,
      trim: true,
      sparse: true,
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

// Prevent duplicate category names inside the same group
stockCategorySchema.index(
  { groupId: 1, code: 1 },
  {
    unique: true,
    partialFilterExpression: {
      code: { $type: "string" },
    },
  }
);

stockCategorySchema.index({ groupId: 1, isActive: 1 });



const stockGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },

    code: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      required: true,
      trim: true,
    },

    // === BEHAVIOR FLAGS ===

    affectsInventory: {
      type: Boolean,
      default: true,
    },

    isConsumable: {
      type: Boolean,
      default: false,
    },

    isAsset: {
      type: Boolean,
      default: false,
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



/* ======================
   STOCK UNIT
====================== */

const stockUnitSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    dimension: {
      type: String,
      enum: [
        "QUANTITY",
        "WEIGHT",
        "LENGTH",
        "AREA",
        "VOLUME",
        "TIME",
        "PACKAGING",
        "OTHER",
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

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

stockUnitSchema.index({ name: 1 });



const stockItemSchema = new mongoose.Schema(
  {
    /* ======================
       BASIC INFO
    ====================== */
    image: {
      secure_url: String,
      public_id: String,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    /* ======================
       CLASSIFICATION
    ====================== */
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Stock_Category",
      required: true,
      index: true,
    },

    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Stock_Group",
      required: true,
      index: true,
    },

    /* ======================
       UNIT & TYPE
    ====================== */
    unit: {
      type: String,
      required: true, // "bag", "kg", "nos"
    },

    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Stock_Unit",
      default: null,
      index: true,
    },

    itemType: {
      type: String,
      enum: ["INVENTORY", "SERVICE", "ASSET", "MATERIAL"],
      default: "INVENTORY",
    },

    procurementMode: {
      type: String,
      enum: [
        "STORE_STOCK",
        "DIRECT_PROCUREMENT",
        "BOTH",
      ],
      default: "STORE_STOCK",
    },

    // GST
    gstRate: {
      type: Number,
      min: 0,
      default: 0,
    },
    gstType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS"
    }, // GOODS | SERVICE
    hsnSacCode: {
      type: String,
      trim: true,
    }, // HSN for goods, SAC for services


    /* ======================
       ACCOUNTING
    ====================== */

    purchaseLedgerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ledger",
      default: null,
    }, // Used by Purchase Voucher

    salesLedgerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ledger",
      default: null,
    }, // Used by Sales Voucher

    inventoryLedgerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ledger",
      default: null,
    }, // Asset ledger for stock valuation

    issueLedgerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ledger",
      default: null,
    }, // Project/Site material issue expense


    /* ======================
       INVENTORY
    ====================== */

    affectsInventory: {
      type: Boolean,
      default: false,
    },
    trackSerialNo: {
      type: Boolean,
      default: false,
    },
    trackBatch: {
      type: Boolean,
      default: false,
    },
    expiryApplicable: {
      type: Boolean,
      default: false,
    },

    /* ======================
       OPTIONAL METADATA
    ====================== */
    brand: {
      type: String,
      trim: true,
    }, // Ultratech, ACC, etc.
    specification: {
      type: String,
      trim: true,
    }, // 50kg bag, grade, etc.
    attributes: [  // Flexible item-specific attributes
      {
        name: {
          type: String,
          required: true,
          trim: true,
        },

        value: {
          type: String,
          required: true,
          trim: true,
        },

        unit: {
          type: String,
          trim: true,
        },
      },
    ],

    /* ======================
       STATUS
    ====================== */
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true },
);

stockItemSchema.index({ groupId: 1, categoryId: 1, isActive: 1 });



const stockSchema = new mongoose.Schema(
  {
    /* ======================
       IDENTITY
    ====================== */

    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
      index: true,
    },

    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },

    warehouseItemConfigId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse_Item_Config",
      default: null,
      index: true,
    },

    /* ======================
       QUANTITY (BASE UNIT ONLY)
    ====================== */

    quantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    reservedQty: {
      type: Number,
      default: 0,
      min: 0,
    },

    /* ======================
       VALUATION
    ====================== */

    avgRate: {
      type: Number,
      default: 0, // per base unit
    },

    stockValue: {
      type: Number,
      default: 0,
    },

    lastPurchaseRate: {
      type: Number,
      default: 0,
    },

    /* ======================
       META
    ====================== */

    lastTransactionAt: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

// One balance record per item per store
stockSchema.index(
  { itemId: 1, storeId: 1 },
  { unique: true }
);

stockSchema.index({ storeId: 1, isActive: 1 });



const stockAdjustmentLineSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
    },

    systemQty: {
      type: Number,
      required: true,
      min: 0,
    },

    physicalQty: {
      type: Number,
      required: true,
      min: 0,
    },

    differenceQty: {
      type: Number,
      required: true,
    },

    rate: {
      type: Number,
      required: true,
      min: 0,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    reason: {
      type: String,
      trim: true,
    },
  },
  { _id: true }
);

const stockAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },

    businessUnitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BusinessUnit",
      required: true,
      index: true,
    },

    adjustmentDate: {
      type: Date,
      required: true,
    },

    adjustmentType: {
      type: String,
      enum: ["PHYSICAL_COUNT", "DAMAGE", "LOSS", "FOUND", "OTHER"],
      required: true,
    },

    lines: {
      type: [stockAdjustmentLineSchema],
      validate: {
        validator: (lines) => lines.length > 0,
        message: "At least one item is required.",
      },
    },

    totalDifferenceValue: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["DRAFT", "PENDING", "APPROVED", "POSTED", "REJECTED"],
      default: "DRAFT",
      index: true,
    },

    remarks: {
      type: String,
      trim: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    postedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

stockAdjustmentSchema.index({
  storeId: 1,
  adjustmentDate: 1,
});



const stockTransactionSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
      index: true,
    },

    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },

    // Other store involved in a transfer
    contraStoreId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      default: null,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.000001,
    },

    // Inventory valuation rate, not warehouse issue rate
    rate: {
      type: Number,
      required: true,
      min: 0,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    type: {
      type: String,
      enum: ["IN", "OUT"],
      required: true,
      index: true,
    },

    source: {
      type: String,
      enum: [
        "OPENING",
        "PURCHASE",
        "PURCHASE_RETURN",
        "TRANSFER",
        "ISSUE",
        "RETURN",
        "CONSUMPTION",
        "ADJUSTMENT",
      ],
      required: true,
      index: true,
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    referenceModel: {
      type: String,
      required: true,
    },

    referenceLineId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    transactionNumber: {
      type: String,
      trim: true,
    },

    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },

    // Optional snapshot for reference, not the source of truth
    balanceAfter: {
      type: Number,
      default: null,
    },

    remarks: String,

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Useful for store-wise item movement reports
stockTransactionSchema.index({
  storeId: 1,
  itemId: 1,
  date: 1,
});

// Prevent duplicate posting of the same document line
stockTransactionSchema.index(
  {
    referenceId: 1,
    referenceLineId: 1,
    storeId: 1,
    type: 1,
  },
  { unique: true }
);



const stockAuditLineSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
    },

    // System quantity captured when the count is initiated
    systemQty: {
      type: Number,
      required: true,
      min: 0,
    },

    physicalQty: {
      type: Number,
      default: null,
      min: 0,
    },

    difference: {
      type: Number,
      default: 0,
    },

    differenceType: {
      type: String,
      enum: ["EXCESS", "SHORTAGE", "MATCH"],
      default: "MATCH",
    },

    rate: {
      type: Number,
      default: 0,
      min: 0,
    },

    differenceValue: {
      type: Number,
      default: 0,
    },

    remarks: String,
  },
  { _id: true }
);

const stockAuditSchema = new mongoose.Schema(
  {
    auditNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },

    auditDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    auditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [stockAuditLineSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one item is required.",
      },
    },

    attachments: [
      {
        fileUrl: String,
        fileType: String,
      },
    ],

    status: {
      type: String,
      enum: [
        "DRAFT",
        "COUNTED",
        "PENDING_APPROVAL",
        "APPROVED",
        "POSTED",
        "REJECTED",
        "CANCELLED",
      ],
      default: "DRAFT",
      index: true,
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    adjustmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Stock_Adjustment",
      default: null,
    },

    narration: String,

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

stockAuditSchema.index({
  storeId: 1,
  auditDate: -1,
});



const Stock_Category = mongoose.model("Stock_Category", stockCategorySchema);
const Stock_Group = mongoose.model("Stock_Group", stockGroupSchema);
const Stock_Unit = mongoose.model("Stock_Unit", stockUnitSchema);
const Item = mongoose.model("Item", stockItemSchema);
const Stock = mongoose.model("Stock", stockSchema);
const Stock_Adjustment = mongoose.model("Stock_Adjustment", stockAdjustmentSchema);
const Stock_Transaction = mongoose.model("Stock_Transaction", stockTransactionSchema);
const Stock_Audit = mongoose.model("Stock_Audit", stockAuditSchema);

module.exports = {
  Stock,
  Item,
  Stock_Group,
  Stock_Audit,
  Stock_Transaction,
  Stock_Category,
  Stock_Adjustment,
  Stock_Unit,
};
