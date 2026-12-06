const router = require('express').Router();
const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { paginate, pageResult, isId, wrap } = require('../utils');

// Posts are public: any logged-in user can read them.
router.use(auth);

router.get('/', wrap(async (req, res) => {
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    Post.find().sort({ _id: -1 }).skip(p.skip).limit(p.limit).populate('author', 'name').lean(),
    Post.estimatedDocumentCount(),
  ]);
  res.json(pageResult(items, total, p));
}));

// All posts by one user (aggregation scenario 2).
// One pipeline: find the user by _id, then $lookup their posts. The sort and
// paging happen inside the $lookup, on the { author, _id } index.
// We ask for one post more than the page size to know if there is a next page.
router.get('/user/:userId', wrap(async (req, res) => {
  if (!isId(req.params.userId)) return res.status(400).json({ message: 'Invalid id' });
  const p = paginate(req.query);

  const [result] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(req.params.userId) } },
    { $project: { name: 1 } },
    {
      $lookup: {
        from: 'posts',
        localField: '_id',
        foreignField: 'author',
        pipeline: [
          { $sort: { _id: -1 } },
          { $skip: p.skip },
          { $limit: p.limit + 1 },
          { $project: { title: 1, body: 1, createdAt: 1 } },
        ],
        as: 'posts',
      },
    },
  ]);

  if (!result) return res.status(404).json({ message: 'User not found' });
  const hasMore = result.posts.length > p.limit;
  res.json({
    author: { _id: result._id, name: result.name },
    items: result.posts.slice(0, p.limit),
    page: p.page,
    limit: p.limit,
    hasMore,
  });
}));

router.post('/', wrap(async (req, res) => {
  const { title, body } = req.body;
  if (!title) return res.status(400).json({ message: 'title is required' });
  const post = await Post.create({ author: req.user._id, title, body });
  res.status(201).json(post);
}));

// The author or an admin can delete a post.
router.delete('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, author: req.user._id };
  const post = await Post.findOneAndDelete(filter);
  if (!post) return res.status(404).json({ message: 'Post not found' });
  res.json({ message: 'Post deleted' });
}));

module.exports = router;
