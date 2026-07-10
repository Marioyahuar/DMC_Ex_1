const db = require('../db');

const DEFAULT_CATEGORIES = [
  { name: 'Personal', color: '#4f46e5' },
  { name: 'Trabajo', color: '#f59e0b' },
  { name: 'Estudio', color: '#10b981' },
];

function seedDefaultCategories(userId) {
  const insert = db.prepare('INSERT INTO categories (user_id, name, color) VALUES (?, ?, ?)');
  const seed = db.transaction((rows) => {
    for (const row of rows) insert.run(userId, row.name, row.color);
  });
  seed(DEFAULT_CATEGORIES);
}

module.exports = { seedDefaultCategories };
