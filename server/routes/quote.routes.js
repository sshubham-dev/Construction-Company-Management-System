const express = require("express");
const { userAuth } = require("../middlewares/auth.middleware.js");
const { createQuotation,
    getAllQuotations,
    // getQuotationById, updateQuotation, 
    deleteQuotation, getRates, createOrUpdateRate, calculateQuote, getPackages } = require("../controller/quote.controller.js");

const Rates = express.Router();
const Quotation = express.Router();
const Packages = express.Router();

Rates.get("/", userAuth, getRates);
Packages.get("/", getPackages);
Quotation.get("/", userAuth, getAllQuotations);
Rates.post("/", userAuth, createOrUpdateRate);
Quotation.post("/calculate", calculateQuote);
Quotation.post("/", createQuotation);

// Quotation.get("/id/:id", getQuotationById);
// Quotation.put("/id/:id", updateQuotation);
Quotation.delete("/id/:id", deleteQuotation);


module.exports = { Rates, Quotation, Packages }
