const path = require('path');
const connectDB = require(path.resolve(__dirname, '../backend/src/db/connect'));
const { AuditLog, Staff } = require(path.resolve(__dirname, '../backend/src/db/models'));
const mongoose = require(path.resolve(__dirname, '../backend/node_modules/mongoose'));

async function check() {
  await connectDB();
  const staff = await Staff.find({}, 'username').lean();
  const staffMap = Object.fromEntries(staff.map(s => [String(s._id), s.username]));

  const logs = await AuditLog.find({ action: { $in: ['LOGIN_FAILED', 'LOCKOUT'] } }).sort({ _id: -1 }).limit(10).lean();
  for (const l of logs) {
    console.log(l._id.getTimestamp().toISOString(), l.action, 'actor:', staffMap[String(l.actor_staff_id)] || l.actor_staff_id, 'details:', l.details);
  }
  await mongoose.disconnect();
}
check().catch(console.error);
