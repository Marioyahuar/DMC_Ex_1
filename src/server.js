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

if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is not set — using an insecure default. Set it in .env for production use.');
}

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-insecure-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax' },
  })
);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api/auth', authRouter);
app.use('/api/tasks', requireAuth, tasksRouter);
app.use('/api/categories', requireAuth, categoriesRouter);

app.listen(PORT, () => {
  console.log(`DMC Ex 1 - Todo app running at http://localhost:${PORT}`);
});
