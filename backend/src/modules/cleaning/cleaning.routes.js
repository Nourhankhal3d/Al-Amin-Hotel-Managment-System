const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const { requireRole } = require('../../middleware/requireRole');
const requireShift = require('../../middleware/requireShift');
const controller = require('./cleaning.controller');

router.use(authenticate);

router.post('/', requireRole('receptionist'), requireShift, controller.createCleaningTask);
router.get('/', requireRole('receptionist', 'manager', 'submanager'), controller.listCleaningTasks);
router.get('/:task_id', requireRole('receptionist', 'manager', 'submanager'), controller.getCleaningTask);
router.patch('/:task_id', requireRole('receptionist'), requireShift, controller.updateCleaningTask);

module.exports = router;
