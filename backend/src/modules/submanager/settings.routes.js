const router = require('express').Router();
const { Setting, Room } = require('../../db/models');

router.get('/', async (req, res, next) => {
  try {
    const hotelSetting = await Setting.findOne({ key: 'hotel' }).lean();
    const shiftsSetting = await Setting.findOne({ key: 'shifts' }).lean();

    // Count total rooms
    const totalRooms = await Room.countDocuments();

    const hotelValue = hotelSetting?.value || {};
    const shiftsValue = shiftsSetting?.value || {};

    res.json({
      hotel: {
        hotelName: hotelValue.name || 'Al-Amin Hotel',
        location: hotelValue.location || 'Cairo, Egypt',
        floorsCount: hotelValue.count_floors || 3,
        totalRooms: totalRooms
      },
      notifications: {
        payments: true,
        reports: true
      }
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/', async (req, res, next) => {
  try {
    const { hotel, notifications } = req.body;

    if (hotel) {
      // Convert frontend field names to backend field names
      const hotelData = {
        name: hotel.hotelName,
        location: hotel.location,
        count_floors: hotel.floorsCount
      };

      await Setting.findOneAndUpdate(
        { key: 'hotel' },
        { $set: { value: hotelData } },
        { upsert: true }
      );
    }

    // For now, we don't persist notifications (could add to user preferences later)

    // Return the updated data in the same format
    const totalRooms = await Room.countDocuments();
    const hotelSetting = await Setting.findOne({ key: 'hotel' }).lean();
    const hotelValue = hotelSetting?.value || {};

    res.json({
      hotel: {
        hotelName: hotelValue.name || hotel?.hotelName || 'Al-Amin Hotel',
        location: hotelValue.location || hotel?.location || 'Cairo, Egypt',
        floorsCount: hotelValue.count_floors || hotel?.floorsCount || 3,
        totalRooms: totalRooms
      },
      notifications: notifications || {
        payments: true,
        reports: true
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
