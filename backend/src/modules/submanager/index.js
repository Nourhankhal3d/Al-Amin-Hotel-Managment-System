const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const requireRole = require('../../middleware/requireRole');

// Sub-manager routes - only allow sub-manager and admin roles
router.use(authenticate, requireRole('submanager', 'admin'));

router.use('/dashboard', require('./dashboard.routes'));
router.use('/finance', require('./finance.routes'));
router.use('/reports', require('./reports.routes'));
router.use('/settings', require('./settings.routes'));
router.use('/profile', require('./profile.routes'));

module.exports = router;
