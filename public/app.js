const $ = (s) => document.querySelector(s);
let token = localStorage.getItem('token');
let me = JSON.parse(localStorage.getItem('user') || 'null');
let postsUserId = null; // set when looking at one person's posts

async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) logout();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

function show(text, ok = false) {
  $('#msg').textContent = text;
  $('#msg').className = ok ? 'ok' : '';
}

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const date = (d) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const formData = (form) => Object.fromEntries(new FormData(form));

// Shows any error from a handler in the message bar.
const safe = (fn) => async (...args) => {
  try { show(''); await fn(...args); } catch (e) { show(e.message); }
};

// Works with both { page, totalPages } and { page, hasMore } responses.
function pager(el, data, load) {
  const hasNext = data.hasMore ?? data.page < data.totalPages;
  el.innerHTML = '';
  const prev = Object.assign(document.createElement('button'), { textContent: 'Prev', disabled: data.page <= 1 });
  const next = Object.assign(document.createElement('button'), { textContent: 'Next', disabled: !hasNext });
  prev.onclick = () => load(data.page - 1);
  next.onclick = () => load(data.page + 1);
  const info = document.createElement('span');
  info.textContent = data.totalPages !== undefined ? `Page ${data.page} of ${data.totalPages || 1} · ${data.total} total` : `Page ${data.page}`;
  el.append(prev, info, next);
}

// Login and register
function setSession(data) {
  token = data.token;
  me = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(me));
  startApp();
}

function logout() {
  token = null;
  me = null;
  localStorage.clear();
  $('#nav').classList.add('hidden');
  document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
  $('#auth').classList.remove('hidden');
}

$('#loginForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  setSession(await api('/auth/login', 'POST', formData(e.target)));
});

$('#registerForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  setSession(await api('/auth/register', 'POST', formData(e.target)));
});

$('#logout').onclick = logout;

// Tabs
const loaders = {
  notes: () => loadNotes(1),
  posts: () => { postsUserId = null; loadPosts(1); },
  profile: () => loadProfile(),
  users: () => loadUsers(1),
  allNotes: () => loadAllNotes(1),
  interests: () => loadInterests(1),
};

function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== name));
  document.querySelectorAll('nav [data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  show('');
  loaders[name]();
}

document.querySelectorAll('nav [data-view]').forEach((b) => (b.onclick = () => showView(b.dataset.view)));

function startApp() {
  $('#auth').classList.add('hidden');
  $('#nav').classList.remove('hidden');
  $('#who').textContent = me.role === 'admin' ? `${me.name} · admin` : me.name;
  document.querySelectorAll('.admin').forEach((el) => el.classList.toggle('hidden', me.role !== 'admin'));
  showView('notes');
}

// My notes
const loadNotes = safe(async (page) => {
  const data = await api(`/notes?page=${page}&limit=5`);
  $('#notesList').innerHTML = data.items.length
    ? data.items.map((n) => `
      <div class="card">
        <h3>${esc(n.title)}</h3>
        <p>${esc(n.content)}</p>
        <div class="stamp">Edited ${date(n.updatedAt)}</div>
        <div class="actions">
          <button class="secondary small" onclick='editNote(${JSON.stringify(n._id)})'>Edit</button>
          <button class="danger small" onclick='deleteNote(${JSON.stringify(n._id)})'>Delete</button>
        </div>
      </div>`).join('')
    : '<p class="empty">No notes yet. Write your first one above.</p>';
  pager($('#notesPager'), data, loadNotes);
  loadNotes.page = page;
});

window.editNote = safe(async (id) => {
  const n = await api('/notes/' + id);
  const f = $('#noteForm');
  f.id.value = n._id;
  f.title.value = n.title;
  f.content.value = n.content;
});

window.deleteNote = safe(async (id) => {
  if (!confirm('Delete this note?')) return;
  await api('/notes/' + id, 'DELETE');
  show('Note deleted', true);
  loadNotes(1);
});

$('#noteForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  const { id, title, content } = formData(e.target);
  if (id) await api('/notes/' + id, 'PATCH', { title, content });
  else await api('/notes', 'POST', { title, content });
  e.target.reset();
  e.target.id.value = '';
  show('Note saved', true);
  loadNotes(id ? loadNotes.page || 1 : 1);
});

$('#noteCancel').onclick = () => { $('#noteForm').reset(); $('#noteForm').id.value = ''; };

// Posts
const loadPosts = safe(async (page) => {
  const data = postsUserId
    ? await api(`/posts/user/${postsUserId}?page=${page}&limit=5`)
    : await api(`/posts?page=${page}&limit=5`);

  $('#postsTitle').textContent = postsUserId ? `Posts by ${data.author.name}` : 'Posts';
  $('#postsBack').classList.toggle('hidden', !postsUserId);
  $('#postForm').classList.toggle('hidden', !!postsUserId);

  $('#postsList').innerHTML = data.items.length
    ? data.items.map((p) => {
      const author = p.author || data.author; // one person's posts carry the author once, at the top
      const canDelete = me.role === 'admin' || String(author?._id) === String(me._id);
      return `
      <div class="card">
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.body)}</p>
        <div class="meta">
          <a onclick='viewUserPosts(${JSON.stringify(author?._id)})'>${esc(author?.name || 'Deleted user')}</a>
          <span class="stamp"> · ${date(p.createdAt)}</span>
        </div>
        ${canDelete ? `<div class="actions"><button class="danger small" onclick='deletePost(${JSON.stringify(p._id)})'>Delete</button></div>` : ''}
      </div>`;
    }).join('')
    : '<p class="empty">No posts yet.</p>';
  pager($('#postsPager'), data, loadPosts);
});

window.viewUserPosts = (id) => { if (id) { postsUserId = id; loadPosts(1); } };

window.deletePost = safe(async (id) => {
  if (!confirm('Delete this post?')) return;
  await api('/posts/' + id, 'DELETE');
  loadPosts(1);
});

$('#postsBack').onclick = () => { postsUserId = null; loadPosts(1); };

$('#postForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  await api('/posts', 'POST', formData(e.target));
  e.target.reset();
  show('Post published', true);
  loadPosts(1);
});

// Profile
const loadProfile = safe(async () => {
  const u = await api('/auth/me');
  $('#profileForm').name.value = u.name;
  $('#profileForm').interests.value = u.interests.join(', ');
});

$('#profileForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  me = await api('/auth/me', 'PATCH', formData(e.target));
  localStorage.setItem('user', JSON.stringify(me));
  $('#who').textContent = me.role === 'admin' ? `${me.name} · admin` : me.name;
  show('Profile updated', true);
});

// Admin: users
const loadUsers = safe(async (page) => {
  const data = await api(`/users?page=${page}&limit=10`);
  $('#usersList').innerHTML = data.items.map((u) => `
    <tr>
      <td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.role === 'admin' ? 'Admin' : 'User'}</td><td>${u.interests.map((i) => `<span class="tag">${esc(i)}</span>`).join('')}</td>
      <td>
        <button class="secondary small" onclick='editUser(${JSON.stringify(u._id)})'>Edit</button>
        <button class="danger small" onclick='deleteUser(${JSON.stringify(u._id)})'>Delete</button>
      </td>
    </tr>`).join('');
  pager($('#usersPager'), data, loadUsers);
  loadUsers.page = page;
});

window.editUser = safe(async (id) => {
  const u = await api('/users/' + id);
  const f = $('#userForm');
  f.id.value = u._id;
  f.name.value = u.name;
  f.email.value = u.email;
  f.password.value = '';
  f.role.value = u.role;
  f.interests.value = u.interests.join(', ');
});

window.deleteUser = safe(async (id) => {
  if (!confirm('Delete this user and all their notes and posts?')) return;
  await api('/users/' + id, 'DELETE');
  show('User deleted', true);
  loadUsers(1);
});

$('#userForm').onsubmit = safe(async (e) => {
  e.preventDefault();
  const { id, password, ...rest } = formData(e.target);
  const body = password ? { ...rest, password } : rest;
  if (id) await api('/users/' + id, 'PATCH', body);
  else await api('/users', 'POST', body);
  e.target.reset();
  e.target.id.value = '';
  show('User saved', true);
  loadUsers(id ? loadUsers.page || 1 : 1);
});

$('#userCancel').onclick = () => { $('#userForm').reset(); $('#userForm').id.value = ''; };

// Admin: all notes
const loadAllNotes = safe(async (page) => {
  const data = await api(`/notes/all?page=${page}&limit=10`);
  $('#allNotesList').innerHTML = data.items.length
    ? data.items.map((n) => `
      <div class="card">
        <h3>${esc(n.title)}</h3>
        <p>${esc(n.content)}</p>
        <div class="meta">${esc(n.user ? `${n.user.name} <${n.user.email}>` : 'Deleted user')}<span class="stamp"> · ${date(n.createdAt)}</span></div>
      </div>`).join('')
    : '<p class="empty">No notes.</p>';
  pager($('#allNotesPager'), data, loadAllNotes);
});

// Admin: users by interest
const loadInterests = safe(async (page) => {
  const data = await api(`/users/interests?page=${page}&limit=10`);
  $('#interestsList').innerHTML = data.items.length
    ? data.items.map((g) => `
      <div class="card">
        <h3>${esc(g.interest)} <span class="meta">${g.count} user${g.count === 1 ? '' : 's'}</span></h3>
        <div>${g.users.map((u) => `<span class="tag">${esc(u.name)}</span>`).join('')}</div>
      </div>`).join('')
    : '<p class="empty">No interests yet.</p>';
  pager($('#interestsPager'), data, loadInterests);
});

if (token && me) startApp();
