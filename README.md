# Secure Note-Taking Platform

REST API (Node.js, Express, MongoDB/Mongoose, JWT, bcrypt) with a plain HTML/CSS/JS frontend.

## Run

Requires Node 18+ and MongoDB 5.0+ (the `$lookup` uses `localField`/`foreignField` together with a `pipeline`).

```bash
npm install
cp .env.example .env      # set JWT_SECRET
npm run seed              # creates the first admin (ADMIN_EMAIL / ADMIN_PASSWORD)
npm start                 # http://localhost:3000
```

## Roles

| Role  | Can do |
|-------|--------|
| user  | Create, update, delete and list their own notes; write posts; edit own profile and interests |
| admin | Everything a user can, plus add, update, remove and list users, view everyone's notes, and view users grouped by interest |

Passwords are hashed with bcrypt (cost 12) and are never returned (`select: false`).
The JWT carries the user id. On each request the middleware reloads the user by `_id`, so a deleted user or a changed role takes effect immediately.

## API

All list endpoints are paginated with `?page=1&limit=10` (limit is capped at 50).

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | /api/auth/register | public | always creates role `user` |
| POST | /api/auth/login | public | returns `{ token, user }` |
| GET/PATCH | /api/auth/me | user | own profile (name, interests) |
| GET | /api/notes | user | own notes |
| GET | /api/notes/all | admin | everyone's notes |
| GET | /api/notes/:id | owner / admin | |
| POST | /api/notes | user | |
| PATCH/DELETE | /api/notes/:id | owner | |
| GET | /api/users | admin | list users |
| GET | /api/users/interests | admin | aggregation scenario 1 |
| GET/PATCH/DELETE | /api/users/:id | admin | delete also removes the user's notes and posts |
| POST | /api/users | admin | |
| GET | /api/posts | user | public feed |
| GET | /api/posts/user/:userId | user | aggregation scenario 2 |
| POST | /api/posts | user | |
| DELETE | /api/posts/:id | author / admin | |

Send the token as `Authorization: Bearer <token>`.

## Indexes

Every index is defined with `schema.index()` in `src/models`. There are only four indexes beyond the default `_id` index:

| Collection | Index | Supports |
|---|---|---|
| users | `{ email: 1 }` unique | login `findOne({ email })`, email uniqueness |
| users | `{ interests: 1 }` | scenario 1: first `$match` of the group-by-interests pipeline |
| notes | `{ user: 1, _id: -1 }` | "my notes" `find({ user }).sort({ _id: -1 })` and its count; `deleteMany({ user })` |
| posts | `{ author: 1, _id: -1 }` | scenario 2: `$lookup` on `author` sorted by `_id`; `deleteMany({ author })` |

Why there are no other indexes:
- Lists sort by `_id` (newest first) instead of `createdAt`. The ObjectId already encodes creation time, so the admin users list, the admin all-notes list and the posts feed all use the default `_id` index.
- Single-document reads, updates and deletes (`GET /users/:id`, `GET /notes/:id`, and so on) filter by `_id`.
- Unfiltered totals use `estimatedDocumentCount()`, which reads collection metadata and needs no index.
- The compound indexes lead with `user` / `author`, so a separate single-field index on those fields would be redundant.

I checked each of these queries with `explain()`. All of them use the index listed here, and none of them scan the whole collection or sort in memory.

## Aggregations

### Scenario 1: users grouped by interests

Code: `src/routes/users.js`.
This is exactly one `User.collection.aggregate()` call:
`$match { interests: { $gt: '' } }` (IXSCAN on `interests_1`, which skips users with no interests) → `$project` → `$unwind` → `$group` by interest → `$sort` → `$facet` (total count + `$skip`/`$limit`).
Grouping, counting and pagination all happen in the same pipeline.

### Scenario 2: posts of a user

Code: `src/routes/posts.js`.
This is a single pipeline on `users`:
`$match { _id }` (default index) → `$lookup` into `posts` on `author`, with a sub-pipeline `$sort { _id: -1 }` → `$skip` → `$limit`.
The sub-pipeline uses `author_1__id_-1`. It fetches `limit + 1` posts so the API can return `hasMore` without running a second query.

## Structure

```
src/
  server.js          app setup and error handling
  seedAdmin.js       creates the first admin
  utils.js           pagination and helpers
  middleware/auth.js JWT auth and adminOnly
  models/            User, Note, Post (with indexes)
  routes/            auth, notes, users, posts
public/              index.html, style.css, app.js (vanilla JS)
```
