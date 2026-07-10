const express = require('express');
const db = require('../db');
const { notifyTelegram } = require('../services/telegram');

const router = express.Router();

const SELECT_TASKS = `
  SELECT
    t.*,
    c.name AS category_name,
    c.color AS category_color,
    (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtasks_total,
    (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.completed = 1) AS subtasks_done
  FROM tasks t
  LEFT JOIN categories c ON c.id = t.category_id
`;

function getTaskWithSubtasks(id, userId) {
  const task = db.prepare(`${SELECT_TASKS} WHERE t.id = ? AND t.user_id = ?`).get(id, userId);
  if (!task) return null;
  task.subtasks = db.prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, id ASC').all(id);
  return task;
}

function categoryBelongsToUser(categoryId, userId) {
  if (categoryId === null || categoryId === undefined) return true;
  return !!db.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').get(categoryId, userId);
}

router.get('/', (req, res) => {
  const { category_id } = req.query;

  const tasks = category_id
    ? db.prepare(`${SELECT_TASKS} WHERE t.user_id = ? AND t.category_id = ? ORDER BY t.completed ASC, t.due_date IS NULL, t.due_date ASC, t.id DESC`).all(req.userId, category_id)
    : db.prepare(`${SELECT_TASKS} WHERE t.user_id = ? ORDER BY t.completed ASC, t.due_date IS NULL, t.due_date ASC, t.id DESC`).all(req.userId);

  const subtasksByTask = db.prepare(`
    SELECT s.* FROM subtasks s
    JOIN tasks t ON t.id = s.task_id
    WHERE t.user_id = ?
    ORDER BY s.position ASC, s.id ASC
  `).all(req.userId);

  for (const task of tasks) {
    task.subtasks = subtasksByTask.filter((s) => s.task_id === task.id);
  }

  res.json(tasks);
});

router.post('/', async (req, res) => {
  const { title, description = '', priority = 'medium', due_date = null, category_id = null } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }

  if (!categoryBelongsToUser(category_id, req.userId)) {
    return res.status(400).json({ error: 'invalid category_id' });
  }

  const stmt = db.prepare(`
    INSERT INTO tasks (user_id, title, description, priority, due_date, category_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(req.userId, title.trim(), description, priority, due_date, category_id);
  const task = getTaskWithSubtasks(result.lastInsertRowid, req.userId);

  // Notificaciones de Telegram deshabilitadas temporalmente, ver decisión pendiente sobre notificaciones multiusuario
  // await notifyTelegram(`Nueva tarea creada: "${task.title}"`);

  res.status(201).json(task);
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, req.userId);

  if (!existing) {
    return res.status(404).json({ error: 'task not found' });
  }

  const {
    title = existing.title,
    description = existing.description,
    priority = existing.priority,
    due_date = existing.due_date,
    completed = existing.completed,
    category_id = existing.category_id,
  } = req.body;

  if (!categoryBelongsToUser(category_id, req.userId)) {
    return res.status(400).json({ error: 'invalid category_id' });
  }

  db.prepare(`
    UPDATE tasks
    SET title = ?, description = ?, priority = ?, due_date = ?, completed = ?, category_id = ?
    WHERE id = ? AND user_id = ?
  `).run(title, description, priority, due_date, completed ? 1 : 0, category_id, id, req.userId);

  const updated = getTaskWithSubtasks(id, req.userId);

  if (!existing.completed && updated.completed) {
    // Notificaciones de Telegram deshabilitadas temporalmente, ver decisión pendiente sobre notificaciones multiusuario
    // await notifyTelegram(`Tarea completada: "${updated.title}"`);
  }

  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(id, req.userId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'task not found' });
  }

  res.status(204).end();
});

router.post('/:id/subtasks', (req, res) => {
  const { id } = req.params;
  const { title } = req.body;

  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!task) {
    return res.status(404).json({ error: 'task not found' });
  }

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }

  const position = db.prepare('SELECT COUNT(*) AS count FROM subtasks WHERE task_id = ?').get(id).count;
  const result = db.prepare('INSERT INTO subtasks (task_id, title, position) VALUES (?, ?, ?)').run(id, title.trim(), position);
  const subtask = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json(subtask);
});

router.put('/:id/subtasks/:subtaskId', (req, res) => {
  const { id, subtaskId } = req.params;

  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!task) {
    return res.status(404).json({ error: 'task not found' });
  }

  const existing = db.prepare('SELECT * FROM subtasks WHERE id = ? AND task_id = ?').get(subtaskId, id);

  if (!existing) {
    return res.status(404).json({ error: 'subtask not found' });
  }

  const { title = existing.title, completed = existing.completed } = req.body;

  db.prepare('UPDATE subtasks SET title = ?, completed = ? WHERE id = ?').run(title, completed ? 1 : 0, subtaskId);
  const updated = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(subtaskId);

  res.json(updated);
});

router.delete('/:id/subtasks/:subtaskId', (req, res) => {
  const { id, subtaskId } = req.params;

  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!task) {
    return res.status(404).json({ error: 'task not found' });
  }

  const result = db.prepare('DELETE FROM subtasks WHERE id = ? AND task_id = ?').run(subtaskId, id);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'subtask not found' });
  }

  res.status(204).end();
});

module.exports = router;
