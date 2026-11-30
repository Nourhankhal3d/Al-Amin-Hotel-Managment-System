const router = require('express').Router();
const { DailyClosing, Payment, Room } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const { period = 'daily' } = req.query;

    // Get current daily closing for basic stats
    const dailyClosing = await DailyClosing.findOne({ status: 'OPEN' }).lean();
    const payments = await Payment.find({}).sort({ created_at: -1 }).limit(100).lean();
    const rooms = await Room.find({}).lean();

    const revenue = dailyClosing ? dailyClosing.total_revenue / 100 : 0;
    const expenses = 0;
    const occupiedRooms = rooms.filter(r => r.status === 'occupied').length;

    res.json({
      period,
      date: new Date().toISOString().split('T')[0],
      revenue,
      revenue_change_percentage: 0,
      expenses,
      net_profit: revenue - expenses,
      margin_percentage: revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0,
      occupancy_rate: rooms.length > 0 ? (occupiedRooms / rooms.length) * 100 : 0,
      occupied_rooms: occupiedRooms,
      total_rooms: rooms.length,
      transactions: payments.length,
      avg_transaction: payments.length > 0 ? revenue / payments.length : 0,
      chart: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [{
          label: 'Revenue',
          data: [0, 0, 0, 0, 0, 0, revenue]
        }]
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
