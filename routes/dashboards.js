const express = require('express');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Teammates: add your admin pages here (all are already protected)
router.get('/admin/dashboard', requireRole('admin'), (req, res) =>
  res.render('admin/dashboard', { title: 'Admin Dashboard' })
);

// Teammates: add your user pages here
router.get('/user/dashboard', requireRole('user'), (req, res) =>
  res.render('user/dashboard', { title: 'Dashboard' })
);

module.exports = router;
