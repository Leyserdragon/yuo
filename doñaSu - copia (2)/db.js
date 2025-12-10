const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'data.db');
const db = new Database(dbPath);

db.exec(`CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price REAL DEFAULT 0,
  stock INTEGER DEFAULT 0,
  image TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

const insertStmt = db.prepare('INSERT INTO products (name, price, stock, image) VALUES (?, ?, ?, ?)');
const getAllStmt = db.prepare('SELECT id, name, price, stock, image, created_at FROM products ORDER BY id DESC');
const getByIdStmt = db.prepare('SELECT id, name, price, stock, image, created_at FROM products WHERE id = ?');
const updateStmt = db.prepare('UPDATE products SET name = ?, price = ?, stock = ?, image = ? WHERE id = ?');
const deleteStmt = db.prepare('DELETE FROM products WHERE id = ?');

module.exports = {
  getAll: () => getAllStmt.all(),
  insert: ({ name, price, stock, image }) => {
    const info = insertStmt.run(name, price || 0, stock || 0, image || '');
    return getByIdStmt.get(info.lastInsertRowid);
  },
  update: (id, { name, price, stock, image }) => {
    const curr = getByIdStmt.get(id);
    if (!curr) return null;
    updateStmt.run(name ?? curr.name, price ?? curr.price, stock ?? curr.stock, image ?? curr.image, id);
    return getByIdStmt.get(id);
  },
  delete: (id) => {
    const curr = getByIdStmt.get(id);
    if (!curr) return false;
    deleteStmt.run(id);
    return true;
  }
};
