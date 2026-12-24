const express = require("express");
const Ledger = express.Router();
const Group = express.Router();
const CostCenter = express.Router();
const {
  create,
  getAll,
  getOne,
  update,
  remove,

  createGroup,
  getGroups,
  updateGroup,

  createCostCenter,
  getCostCenters,
  updateCostCenter,
  deleteCostCenter,
  getGroup,
  deleteGroup,
} = require("../controller/ledger.controller"); // Adjust the path as necessary

const { adminAuth, userAuth } = require("../middlewares/auth.middleware");

Ledger.route("/").get( getAll).post(userAuth, create);
// Ledger.route("/map/:id").put(mapLedger);

Group.route("/").get(getGroups).post(userAuth,createGroup);

CostCenter.route("/").get(getCostCenters).post(userAuth,createCostCenter);

Group.route("/:id").get(getGroup).put(userAuth,updateGroup).delete(userAuth, deleteGroup)
Ledger.route("/:id").get(getOne).put(userAuth, update).delete(userAuth, remove);
CostCenter.route("/:id").put(userAuth,updateCostCenter).delete(userAuth,deleteCostCenter);

module.exports = { Ledger, Group, CostCenter };
