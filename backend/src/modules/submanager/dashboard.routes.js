const router = require('express').Router();
const { DailyClosing, Payment } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get current daily closing
    const dailyClosing = await DailyClosing.findOne({ status: 'OPEN' }).lean();

    // Get today's payments
    const payments = await Payment.find({
      created_at: { $gte: today }
    }).lean();

    // Calculate totals
    const revenueTotal = dailyClosing ? dailyClosing.total_revenue : 0;
    const expenseTotal = 0; // TODO: Add expense calculation if needed
    const refundedTotal = dailyClosing ? dailyClosing.total_refunds : 0;

    // Create hourly chart data (simplified)
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const points = Array.from({ length: 24 }, () => 0);

    // Calculate payment method breakdown
    const paymentMethods = [
      { id: 'cash', amount: dailyClosing ? dailyClosing.cash_total : 0 },
      { id: 'instapay', amount: dailyClosing ? dailyClosing.instapay_total : 0 },
      { id: 'vodafone_cash', amount: dailyClosing ? dailyClosing.vodafone_cash_total : 0 },
    ];

    res.json({
      chartDate: today.toISOString().split('T')[0],
      transactionCount: payments.length,
      expenseRecordCount: 0,
      operationCount: payments.length,
      revenueTotal,
      expenseTotal,
      netAmount: revenueTotal - expenseTotal - refundedTotal,
      refundedTotal,
      chart: { points, hours },
      paymentMethods,
      expenseSources: []
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
