const connectDB = require('../backend/src/db/connect');
const { Staff } = require('../backend/src/db/models');
const argon2 = require('../backend/node_modules/argon2');
const mongoose = require('mongoose');

async function fixAll() {
  await connectDB();
  const hash = await argon2.hash('Password123');
  for (const username of ['ahmed_morning', 'sarah_evening', 'omar_night']) {
    await Staff.updateOne(
      { username },
      {
        $set: {
          password_hash: hash,
          failed_attempts: 0,
          locked_until: null,
          lock_level: 0,
          active: true,
        },
      }
    );
    const s = await Staff.findOne({ username });
    const ok = await argon2.verify(s.password_hash, 'Password123');
    console.log(username, 'verified with Password123:', ok);
  }
  await mongoose.disconnect();
}
fixAll().catch(console.error);
