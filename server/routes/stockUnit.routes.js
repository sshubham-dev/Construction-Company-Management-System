const express = require("express");
const controller = require("../controller/stockUnit.controller");
const router = express.Router();

router.route("/")
  .get(controller.listUnits)
  .post(controller.createUnit);

router.route("/:id")
  .get(controller.getUnit)
  .put(controller.updateUnit)
  .delete(controller.deleteUnit);

module.exports = router;
