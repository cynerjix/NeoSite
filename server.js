const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, 'users.json');

// Ensure users file exists
if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify([]));
}

function readUsers() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeUsers(users) {
  fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2));
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'local-dev-secret-change-in-prod',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 } // 24 hours
}));

// Mod credentials (server-side only)
const MOD_USERNAME = 'neotumibay';
const MOD_PASSWORD = 'neodale12';

// Middleware: require user login
function requireAuth(req, res, next) {
  if (req.session.userId) return next();
  res.status(401).json({ error: 'Not authenticated' });
}

// Middleware: require mod login
function requireMod(req, res, next) {
  if (req.session.isMod) return next();
  res.status(401).json({ error: 'Not authorized' });
}

// --- Auth routes ---

app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  if (username.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const users = readUsers();
  if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: 'Username already taken.' });
  }

  const hash = await bcrypt.hash(password, 12);
  const newUser = { id: Date.now().toString(), username, passwordHash: hash, createdAt: new Date().toISOString() };
  users.push(newUser);
  writeUsers(users);

  req.session.userId = newUser.id;
  req.session.username = newUser.username;
  res.json({ message: 'Account created!', username: newUser.username });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const users = readUsers();
  const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ message: 'Logged in!', username: user.username });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ message: 'Logged out.' });
  });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ username: req.session.username });
});

// --- Extra pages ---

app.get('/camera', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'camera.html'));
});

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

// --- Mod routes ---

app.get('/mod', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'mod.html'));
});

app.post('/api/mod-login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  if (username !== MOD_USERNAME || password !== MOD_PASSWORD) {
    return res.status(401).json({ error: 'Invalid mod credentials.' });
  }
  req.session.isMod = true;
  req.session.modUsername = username;
  res.json({ message: 'Mod logged in.', username });
});

app.post('/api/mod-logout', (req, res) => {
  req.session.destroy(() => res.json({ message: 'Logged out.' }));
});

app.get('/api/mod/me', requireMod, (req, res) => {
  res.json({ username: req.session.modUsername });
});

app.get('/api/mod/users', requireMod, (req, res) => {
  const users = readUsers().map(({ id, username, createdAt }) => ({ id, username, createdAt }));
  res.json(users);
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
