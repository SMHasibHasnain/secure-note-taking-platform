const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: '' },
  },
  { timestamps: true }
);

// Used by the $lookup that loads one user's posts, newest first.
// Deleting a user's posts uses it too.
postSchema.index({ author: 1, _id: -1 });

// The feed sorts by _id and delete filters by _id, so those need nothing extra.

module.exports = mongoose.model('Post', postSchema);
