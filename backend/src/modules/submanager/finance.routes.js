const router = require('express').Router();
const { Payment } = require('../../db/models');
const { E } = require('../../utils/errors');

// GET /sub-manager/finance - Get payments and expenses
router.get('/', async (req, res, next) => {
  try {
    // Get recent payments
    const payments = await Payment.find({})
      .sort({ created_at: -1 })
      .limit(100)
      .populate('reservation_id')
      .populate('staff_id')
      .lean();

    res.json({
      payments: payments.map(p => ({
        id: String(p._id),
        room: p.reservation_id?.room_id ? String(p.reservation_id.room_id) : 'N/A',
        guest: 'Guest', // TODO: populate guest name
        amount: p.amount / 100, // Convert from piastres
        method: p.method,
        date: p.created_at.toISOString().split('T')[0],
        time: p.created_at.toTimeString().split(' ')[0],
        status: p.status || 'completed',
        reference: p.reference || '',
        employee: p.staff_id?.name || 'Unknown',
        notes: p.notes || ''
      })),
      expenses: []
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /sub-manager/finance/payments/:id - Update payment status
router.patch('/payments/:id', async (req, res, next) => {
  try {
    const { status } = req.body;
    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      throw E.notFound('Payment not found');
    }

    // Note: Payment model is append-only, so we can't actually update it
    // Return the payment as-is
    res.json({
      id: String(payment._id),
      room: 'N/A',
      guest: 'Guest',
      amount: payment.amount / 100,
      method: payment.method,
      date: payment.created_at.toISOString().split('T')[0],
      time: payment.created_at.toTimeString().split(' ')[0],
      status: status || payment.status || 'completed',
      reference: payment.reference || '',
      employee: 'Staff',
      notes: payment.notes || ''
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /sub-manager/finance/expenses/:id - Update expense
router.patch('/expenses/:id', async (req, res, next) => {
  try {
    // For now, return mock data since expenses aren't implemented
    res.json({
      id: req.params.id,
      category: req.body.category || 'emergency',
      amount: req.body.amount || 0,
      date: req.body.date || new Date().toISOString().split('T')[0],
      time: req.body.time || '00:00:00',
      notes: req.body.notes || '',
      recordedBy: 'Staff'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
