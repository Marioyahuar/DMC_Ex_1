const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const { seedDefaultCategories } = require('../services/defaultCategories');

const router = express.Router();
const SALT_ROUNDS = 10;

// Compared against when the email is unknown, to keep login timing uniform.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), SALT_ROUNDS);

// Rotates the session id so a pre-authentication cookie cannot be replayed
// against the authenticated session (session fixation).
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'password must be at least 8 characters' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    let userId;
    try {
      const createUser = db.transaction(() => {
        const result = db
          .prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
          .run(normalizedEmail, passwordHash);
        seedDefaultCategories(result.lastInsertRowid);
        return result.lastInsertRowid;
      });
      userId = createUser();
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ error: 'email already registered' });
      }
      throw err;
    }

    await startSession(req, userId);
    res.status(201).json({ id: userId, email: normalizedEmail });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);

    // Always run a comparison so response time does not reveal whether the
    // email is registered.
    const valid = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !valid) {
      return res.status(401).json({ error: 'invalid credentials' });
    }

    await startSession(req, user.id);
    res.json({ id: user.id, email: user.email });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.status(204).end();
  });
});

router.get('/me', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'authentication required' });
  }

  const user = db.prepare('SELECT id, email FROM users WHERE id = ?').get(req.session.userId);
  if (!user) {
    return res.status(401).json({ error: 'authentication required' });
  }

  res.json(user);
});

module.exports = router;
