const router = require('express').Router();
const { Setting } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const hotelSetting = await Setting.findOne({ key: 'hotel' }).lean();
    const shiftsSetting = await Setting.findOne({ key: 'shifts' }).lean();

    const hotelValue = hotelSetting?.value || {};
    const shiftsValue = shiftsSetting?.value || {};

    res.json({
      hotel: {
        name: hotelValue.name || 'Al-Amin Hotel',
        location: hotelValue.location || 'Cairo, Egypt',
        floors_count: hotelValue.count_floors || 3
      },
      shifts: {
        morning: shiftsValue.morning || { start: 7, end: 16 },
        evening: shiftsValue.evening || { start: 16, end: 23 },
        night: shiftsValue.night || { start: 23, end: 7 }
      }
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/', async (req, res, next) => {
  try {
    const { hotel, shifts } = req.body;

    if (hotel) {
      await Setting.findOneAndUpdate(
        { key: 'hotel' },
        { $set: { value: hotel } },
        { upsert: true }
      );
    }

    if (shifts) {
      await Setting.findOneAndUpdate(
        { key: 'shifts' },
        { $set: { value: shifts } },
        { upsert: true }
      );
    }

    res.json({ hotel, shifts });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
