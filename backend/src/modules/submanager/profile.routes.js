const router = require('express').Router();
const { Staff, Room } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const userId = req.auth.staff._id;

    // Get user data
    const user = await Staff.findById(userId).lean();
    if (!user) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    }

    // Get real stats from database
    const staffCount = await Staff.countDocuments({ active: true });
    const rooms = await Room.find({}).lean();
    const floors = [...new Set(rooms.map(r => r.floor))].length;

    res.json({
      name: user.name,
      email: user.email || '',
      phone: user.phone || '',
      role: user.role,
      department: user.department || '',
      stats: {
        managedEmployees: staffCount,
        managedRooms: rooms.length,
        managedFloors: floors,
        reportsCreated: 0, // TODO: Track reports in database
        managementTasks: {
          total: 0,
          completed: 0
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
