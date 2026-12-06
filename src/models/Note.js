const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, default: '' },
  },
  { timestamps: true }
);

// A user's own notes: find({ user }).sort({ _id: -1 }) and the matching count.
// `user` comes first so the filter and the sort both come from the index.
// Deleting a user's notes uses it too.
noteSchema.index({ user: 1, _id: -1 });

// Single-note reads and writes filter by _id, and the admin list of all notes
// sorts by _id, so the built-in _id index covers them.

module.exports = mongoose.model('Note', noteSchema);
