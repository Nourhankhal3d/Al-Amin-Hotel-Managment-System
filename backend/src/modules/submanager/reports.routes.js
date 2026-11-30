const router = require('express').Router();
const { DailyClosing, Payment, Room } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const { period = 'day' } = req.query;

    // Get current daily closing for basic stats
    const dailyClosing = await DailyClosing.findOne({ status: 'OPEN' }).lean();
    const payments = await Payment.find({}).sort({ created_at: -1 }).limit(100).lean();
    const rooms = await Room.find({}).lean();

    const totalRevenue = dailyClosing ? dailyClosing.total_revenue / 100 : 0;
    const totalExpenses = 0;
    const netProfit = totalRevenue - totalExpenses;
    const occupiedRooms = rooms.filter(r => r.status === 'occupied').length;

    // Calculate payment breakdown
    const paymentBreakdown = [
      { id: 'cash', amount: dailyClosing ? dailyClosing.cash_total / 100 : 0 },
      { id: 'instapay', amount: dailyClosing ? dailyClosing.instapay_total / 100 : 0 },
      { id: 'vodafone_cash', amount: dailyClosing ? dailyClosing.vodafone_cash_total / 100 : 0 },
    ];

    // Calculate room performance by type
    const roomTypeMap = new Map();
    rooms.forEach(room => {
      const type = room.room_type || 'Standard';
      if (!roomTypeMap.has(type)) {
        roomTypeMap.set(type, { roomType: type, occupied: 0, total: 0, revenue: 0 });
      }
      const stats = roomTypeMap.get(type);
      stats.total += 1;
      if (room.status === 'occupied') stats.occupied += 1;
    });

    const roomPerformance = Array.from(roomTypeMap.values()).map(stats => ({
      roomType: stats.roomType,
      occupancy: stats.total > 0 ? (stats.occupied / stats.total) * 100 : 0,
      rooms: stats.total,
      revenue: 0 // TODO: Calculate from payments
    }));

    // Create revenue/expense chart data
    const revenueExpenseChart = Array.from({ length: 7 }, (_, i) => ({
      label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i],
      revenue: i === 6 ? totalRevenue : 0,
      expenses: 0
    }));

    res.json({
      reportDate: new Date().toISOString().split('T')[0],
      transactionCount: payments.length,
      totalRevenue,
      totalExpenses,
      netProfit,
      collectionRate: 100, // Assuming 100% collection for now
      revenueTrend: 0,
      expensesTrend: 0,
      profitTrend: 0,
      collectionTrend: 0,
      paymentBreakdown,
      expenseBreakdown: [],
      roomPerformance,
      revenueExpenseChart,
      transactions: []
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
