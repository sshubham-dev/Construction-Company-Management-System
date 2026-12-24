const express = require('express');
const Contractor = express.Router();
const { getContractors, getContractor, createContractor, updateContractor, deleteContractor } = require('../controller/contractor.controller');
const { userAuth } = require('../middlewares/auth.middleware');

Contractor.route('/')
    .get(getContractors)
    .post(userAuth, createContractor);
Contractor.route('/:id').get( getContractor).put(updateContractor).delete(userAuth, deleteContractor);

module.exports = Contractor;
