const router = require('express').Router();
const Note = require('../models/Note');
const { auth, adminOnly } = require('../middleware/auth');
const { paginate, pageResult, isId, wrap } = require('../utils');

router.use(auth);

// The logged-in user's notes, newest first.
router.get('/', wrap(async (req, res) => {
  const p = paginate(req.query);
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    Note.find(filter).sort({ _id: -1 }).skip(p.skip).limit(p.limit).lean(),
    Note.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, p));
}));

// Admin only: everyone's notes.
router.get('/all', adminOnly, wrap(async (req, res) => {
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    Note.find().sort({ _id: -1 }).skip(p.skip).limit(p.limit).populate('user', 'name email').lean(),
    Note.estimatedDocumentCount(),
  ]);
  res.json(pageResult(items, total, p));
}));

// Owners can do anything with their notes. Admins can read any note but not change it.
const noteFilter = (req, allowAdmin) =>
  allowAdmin && req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };

router.get('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const note = await Note.findOne(noteFilter(req, true)).lean();
  if (!note) return res.status(404).json({ message: 'Note not found' });
  res.json(note);
}));

router.post('/', wrap(async (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ message: 'title is required' });
  const note = await Note.create({ user: req.user._id, title, content });
  res.status(201).json(note);
}));

router.patch('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const update = {};
  if (req.body.title !== undefined) update.title = req.body.title;
  if (req.body.content !== undefined) update.content = req.body.content;

  const note = await Note.findOneAndUpdate(noteFilter(req, false), update, { returnDocument: 'after', runValidators: true });
  if (!note) return res.status(404).json({ message: 'Note not found' });
  res.json(note);
}));

router.delete('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const note = await Note.findOneAndDelete(noteFilter(req, false));
  if (!note) return res.status(404).json({ message: 'Note not found' });
  res.json({ message: 'Note deleted' });
}));

module.exports = router;
