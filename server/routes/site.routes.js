// siteRoute.js
const express = require('express');
const Site = express.Router();
const { getSites, createSite, getSite, updateSite, deleteSite, siteByUser } = require('../controller/site.controller');
const { adminAuth, userAuth, clientAuth  } = require('../middlewares/auth.middleware');
const upload = require('../middlewares/Upload');

// GET /api/sites - Get all sites
Site.get('/', getSites);
Site.post('/', upload.single('agreement'), adminAuth, createSite);
Site.get('/user/:userId', siteByUser);
Site.get('/:id',  getSite);
Site.put('/:id', upload.single('agreement'), userAuth, updateSite);
Site.delete('/:id', adminAuth, deleteSite);


module.exports = Site;
