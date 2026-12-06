const router = require('express').Router();
const User = require('../models/User');
const Note = require('../models/Note');
const Post = require('../models/Post');
const { auth, adminOnly } = require('../middleware/auth');
const { paginate, pageResult, isId, cleanInterests, wrap } = require('../utils');

router.use(auth, adminOnly);

router.get('/', wrap(async (req, res) => {
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    User.find().sort({ _id: -1 }).skip(p.skip).limit(p.limit).lean(),
    User.estimatedDocumentCount(),
  ]);
  res.json(pageResult(items, total, p));
}));

// Users grouped by interest (aggregation scenario 1).
// The task allows exactly one aggregate() call, so the total count and the
// page are both worked out inside the pipeline with $facet.
router.get('/interests', wrap(async (req, res) => {
  const p = paginate(req.query);

  const [result] = await User.collection.aggregate([
    // Runs on the interests index and skips users who have none
    { $match: { interests: { $gt: '' } } },
    { $project: { name: 1, email: 1, interests: 1 } },
    { $unwind: '$interests' },
    {
      $group: {
        _id: '$interests',
        count: { $sum: 1 },
        users: { $push: { _id: '$_id', name: '$name', email: '$email' } },
      },
    },
    { $sort: { count: -1, _id: 1 } },
    {
      $facet: {
        meta: [{ $count: 'total' }],
        items: [
          { $skip: p.skip },
          { $limit: p.limit },
          { $project: { _id: 0, interest: '$_id', count: 1, users: 1 } },
        ],
      },
    },
  ]).toArray();

  res.json(pageResult(result.items, result.meta[0]?.total || 0, p));
}));

router.get('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const user = await User.findById(req.params.id).lean();
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json(user);
}));

router.post('/', wrap(async (req, res) => {
  const { name, email, password, role, interests } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'name, email and password are required' });
  const user = await User.create({ name, email, password, role, interests: cleanInterests(interests) || [] });
  user.password = undefined;
  res.status(201).json(user);
}));

// Load and save instead of findByIdAndUpdate so a new password gets hashed.
router.patch('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const { name, email, password, role } = req.body;
  if (name) user.name = name;
  if (email) user.email = email;
  if (password) user.password = password;
  if (role) user.role = role;
  const interests = cleanInterests(req.body.interests);
  if (interests) user.interests = interests;

  await user.save();
  user.password = undefined;
  res.json(user);
}));

// Removes the user along with their notes and posts.
router.delete('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: 'You cannot delete yourself' });

  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  await Promise.all([Note.deleteMany({ user: user._id }), Post.deleteMany({ author: user._id })]);
  res.json({ message: 'User deleted' });
}));

module.exports = router;
