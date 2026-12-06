const mongoose = require('mongoose');

// Reads ?page and ?limit from the query string. Limit is capped at 50.
function paginate(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
}

function pageResult(items, total, { page, limit }) {
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

const isId = (id) => mongoose.isValidObjectId(id);

// Turns "Chess, reading , chess" into ['chess', 'reading'].
function cleanInterests(value) {
  if (value === undefined) return undefined;
  const list = Array.isArray(value) ? value : String(value).split(',');
  return [...new Set(list.map((i) => String(i).trim().toLowerCase()).filter(Boolean))];
}

// Lets async handlers throw and still reach the error handler in server.js.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

module.exports = { paginate, pageResult, isId, cleanInterests, wrap };
