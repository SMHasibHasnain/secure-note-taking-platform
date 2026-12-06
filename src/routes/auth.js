const router = require('express').Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { cleanInterests, wrap } = require('../utils');

const sign = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

const publicUser = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role, interests: u.interests });

// Anyone can sign up, but only as a normal user.
router.post('/register', wrap(async (req, res) => {
  const { name, email, password, interests } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'name, email and password are required' });
  if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });

  const user = await User.create({ name, email, password, interests: cleanInterests(interests) || [] });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'email and password are required' });

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', auth, (req, res) => res.json(publicUser(req.user)));

// Users can change their own name and interests, nothing else.
router.patch('/me', auth, wrap(async (req, res) => {
  const update = {};
  if (req.body.name) update.name = req.body.name;
  const interests = cleanInterests(req.body.interests);
  if (interests) update.interests = interests;

  const user = await User.findByIdAndUpdate(req.user._id, update, { returnDocument: 'after', runValidators: true });
  res.json(publicUser(user));
}));

module.exports = router;
