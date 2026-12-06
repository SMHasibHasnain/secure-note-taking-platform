// Run with `npm run seed` to create the first admin account.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');

(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/secure_notes');
  const email = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const exists = await User.findOne({ email });
  if (exists) {
    console.log(`Admin ${email} already exists`);
  } else {
    await User.create({
      name: 'Admin',
      email,
      password: process.env.ADMIN_PASSWORD || 'admin123',
      role: 'admin',
    });
    console.log(`Admin created: ${email}`);
  }
  await mongoose.disconnect();
})();
