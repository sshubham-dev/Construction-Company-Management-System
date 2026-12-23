require("dotenv").config();

const mongoose = require("mongoose");

const {
    migrateInventoryCodes,
} = require("./services/Inventory/inventoryCodeMigration.service");

const runMigration = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB connected.");

        // FIRST RUN: Preview only. No database changes.
        const result = await migrateInventoryCodes({
            dryRun: false,
        });

        console.log("Migration preview:");
        console.log(JSON.stringify(result, null, 2));

        // After checking the preview and taking a backup,
        // change dryRun to false and run again.

    } catch (error) {
        console.error("Migration failed:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

runMigration();