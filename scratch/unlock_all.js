const path = require('path');
const connectDB = require(path.resolve(__dirname, '../backend/src/db/connect'));
const { Staff } = require(path.resolve(__dirname, '../backend/src/db/models'));
const argon2 = require(path.resolve(__dirname, '../backend/node_modules/argon2'));
const mongoose = require(path.resolve(__dirname, '../backend/node_modules/mongoose'));

async function unlockAll() {
  await connectDB();
  const hash = await argon2.hash('Password123');
  const list = ['ahmed_morning', 'sarah_evening', 'omar_night'];

  for (const u of list) {
    await Staff.updateOne(
      { username: u },
      {
        $set: {
          password_hash: hash,
          failed_attempts: 0,
          lock_level: 0,
          locked_until: null,
          active: true,
        }
      }
    );
    const s = await Staff.findOne({ username: u });
    console.log(u, '-> Unlocked! failed_attempts:', s.failed_attempts, 'locked_until:', s.locked_until);
  }
  await mongoose.disconnect();
}
unlockAll().catch(console.error);
