const express = require("express");
const controller = require("../controller/stockUnitConversion.controller");
const router = express.Router();

router.route("/")
  .get(controller.listConversions)
  .post(controller.createConversion);

router.route("/:id")
  .put(controller.updateConversion)
  .delete(controller.deleteConversion);

module.exports = router;
