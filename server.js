const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, 'users.json');

// ---- PostgreSQL (Railway) or JSON fallback (local) ----
let pool = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `).catch(e => console.error('DB init error:', e.message));
  console.log('Using PostgreSQL database');
} else {
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify([]));
  console.log('Using local users.json');
}

async function findUser(username) {
  if (pool) {
    const { rows } = await pool.query(
      'SELECT id, username, password_hash AS "passwordHash", created_at AS "createdAt" FROM users WHERE LOWER(username)=LOWER($1)',
      [username]
    );
    return rows[0] || null;
  }
  const users = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  return users.find(u => u.username.toLowerCase() === username.toLowerCase()) || null;
}

async function createUser(user) {
  if (pool) {
    await pool.query('INSERT INTO users (id, username, password_hash) VALUES ($1,$2,$3)',
      [user.id, user.username, user.passwordHash]);
    return;
  }
  const users = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  users.push(user);
  fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2));
}

async function getAllUsers() {
  if (pool) {
    const { rows } = await pool.query(
      'SELECT id, username, created_at AS "createdAt" FROM users ORDER BY created_at'
    );
    return rows;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    .map(({ id, username, createdAt }) => ({ id, username, createdAt }));
}

// ---- Middleware ----
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'local-dev-secret-change-in-prod',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));

// set these two in the host's variables (Railway) or your terminal, never in here
const MOD_USERNAME = process.env.MOD_USERNAME;
const MOD_PASSWORD = process.env.MOD_PASSWORD;

function requireAuth(req, res, next) {
  if (req.session.userId) return next();
  res.status(401).json({ error: 'Not authenticated' });
}
function requireMod(req, res, next) {
  if (req.session.isMod) return next();
  res.status(401).json({ error: 'Not authorized' });
}

// ---- Auth routes ----
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });
  if (username.length < 3)    return res.status(400).json({ error: 'Username must be at least 3 characters.' });
  if (password.length < 6)    return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  try {
    if (await findUser(username)) return res.status(409).json({ error: 'Username already taken.' });
    const hash = await bcrypt.hash(password, 12);
    const newUser = { id: Date.now().toString(), username, passwordHash: hash };
    await createUser(newUser);
    req.session.userId = newUser.id;
    req.session.username = newUser.username;
    res.json({ message: 'Account created!', username: newUser.username });
  } catch (e) {
    console.error('Register error:', e.message);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });

  try {
    const user = await findUser(username);
    if (!user) return res.status(401).json({ error: 'Invalid username or password.' });
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(401).json({ error: 'Invalid username or password.' });
    req.session.userId = user.id;
    req.session.username = user.username;
    res.json({ message: 'Logged in!', username: user.username });
  } catch (e) {
    console.error('Login error:', e.message);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ message: 'Logged out.' }));
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ username: req.session.username });
});

// ---- Pages ----
app.get('/camera',  (req, res) => res.sendFile(path.join(__dirname, 'public', 'camera.html')));
app.get('/profile', (req, res) => res.sendFile(path.join(__dirname, 'public', 'profile.html')));
app.get('/mod',     (req, res) => res.sendFile(path.join(__dirname, 'public', 'mod.html')));

// ---- Mod routes ----
app.post('/api/mod-login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });
  if (!MOD_USERNAME || !MOD_PASSWORD) return res.status(503).json({ error: 'Mod login is not set up.' });
  if (username !== MOD_USERNAME || password !== MOD_PASSWORD)
    return res.status(401).json({ error: 'Invalid mod credentials.' });
  req.session.isMod = true;
  req.session.modUsername = username;
  res.json({ message: 'Mod logged in.', username });
});

app.post('/api/mod-logout', (req, res) => {
  req.session.destroy(() => res.json({ message: 'Logged out.' }));
});

app.get('/api/mod/me',    requireMod, (req, res) => res.json({ username: req.session.modUsername }));
app.get('/api/mod/users', requireMod, async (req, res) => {
  try { res.json(await getAllUsers()); }
  catch (e) { res.status(500).json({ error: 'Could not fetch users.' }); }
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
