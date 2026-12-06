const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    interests: { type: [String], default: [] },
  },
  { timestamps: true }
);

// Login looks users up by email, and emails must be unique.
userSchema.index({ email: 1 }, { unique: true });

// Used by the group-by-interests aggregation. Its first $match runs on this
// index, so users with no interests are never read.
userSchema.index({ interests: 1 });

// No other index is needed. Lookups by id and the admin user list
// (sorted by _id, newest first) both use the built-in _id index.

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
