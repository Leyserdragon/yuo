const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname)));

app.get('/api/products', (req, res) => {
  const rows = db.getAll();
  res.json(rows);
});

app.post('/api/products', (req, res) => {
  const { name, price, stock, image } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const product = db.insert({ name, price: Number(price) || 0, stock: Number(stock) || 0, image: image || '' });
  io.emit('product-added', product);
  res.json(product);
});

app.put('/api/products/:id', (req, res) => {
  const id = req.params.id;
  const { name, price, stock, image } = req.body;
  const updated = db.update(id, { name, price: Number(price) || 0, stock: Number(stock) || 0, image });
  if (!updated) return res.status(404).json({ error: 'not found' });
  io.emit('product-updated', updated);
  res.json(updated);
});

app.delete('/api/products/:id', (req, res) => {
  const id = req.params.id;
  const ok = db.delete(id);
  if (!ok) return res.status(404).json({ error: 'not found' });
  io.emit('product-deleted', id);
  res.json({ success: true });
});

io.on('connection', (socket) => {
  console.log('client connected', socket.id);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server listening on ${PORT}`));
