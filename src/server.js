require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const tasksRouter = require('./routes/tasks');
const categoriesRouter = require('./routes/categories');
const authRouter = require('./routes/auth');
const { requireAuth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

if (!process.env.SESSION_SECRET) {
  if (IS_PRODUCTION) {
    console.error('SESSION_SECRET is required in production. Refusing to start.');
    process.exit(1);
  }
  console.warn('SESSION_SECRET is not set — using an insecure development default.');
}

if (IS_PRODUCTION) {
  // Required for secure cookies to survive a reverse proxy terminating TLS.
  app.set('trust proxy', 1);
}

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-insecure-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: IS_PRODUCTION },
  })
);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api/auth', authRouter);
app.use('/api/tasks', requireAuth, tasksRouter);
app.use('/api/categories', requireAuth, categoriesRouter);

// Four arguments: Express identifies error handlers by arity.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'internal server error' });
});

app.listen(PORT, () => {
  console.log(`DMC Ex 1 - Todo app running at http://localhost:${PORT}`);
});
