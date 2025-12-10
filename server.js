// Minimal Express backend for Phone Contact Backup
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'contacts.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ version: '1.0', contacts: [] }, null, 2));
  }
}

function readData() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  try { return JSON.parse(raw); } catch (e) { return { version: '1.0', contacts: [] }; }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/contacts', (req, res) => {
  const data = readData();
  res.json({ contacts: data.contacts });
});

app.post('/api/contacts', (req, res) => {
  const data = readData();
  const contact = req.body || {};
  const now = new Date().toISOString();
  const newContact = Object.assign({}, contact, {
    id: contact.id || generateId(),
    created: contact.created || now,
    updated: now,
    favorite: Boolean(contact.favorite)
  });
  data.contacts.push(newContact);
  writeData(data);
  res.status(201).json(newContact);
});

app.put('/api/contacts/:id', (req, res) => {
  const id = req.params.id;
  const data = readData();
  const idx = data.contacts.findIndex(c => c.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const updated = Object.assign({}, data.contacts[idx], req.body, { updated: new Date().toISOString() });
  data.contacts[idx] = updated;
  writeData(data);
  res.json(updated);
});

app.delete('/api/contacts/:id', (req, res) => {
  const id = req.params.id;
  const data = readData();
  const idx = data.contacts.findIndex(c => c.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const removed = data.contacts.splice(idx, 1)[0];
  writeData(data);
  res.json({ deleted: removed.id });
});

app.post('/api/import', (req, res) => {
  const payload = req.body;
  if (!payload || !Array.isArray(payload.contacts)) return res.status(400).json({ error: 'Invalid payload' });
  const data = readData();
  const existingIds = new Set(data.contacts.map(c => c.id));
  let added = 0;
  payload.contacts.forEach(contact => {
    if (!contact.name || !contact.phone) return;
    if (!contact.id || existingIds.has(contact.id)) contact.id = generateId();
    existingIds.add(contact.id);
    contact.created = contact.created || new Date().toISOString();
    contact.updated = new Date().toISOString();
    contact.favorite = Boolean(contact.favorite);
    data.contacts.push(contact);
    added++;
  });
  writeData(data);
  res.json({ added });
});

app.get('/api/export', (req, res) => {
  const data = readData();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="contacts-backup-${new Date().toISOString().split('T')[0]}.json"`);
  res.send(JSON.stringify({ version: '1.0', exported: new Date().toISOString(), count: data.contacts.length, contacts: data.contacts }, null, 2));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Phone backup API listening on http://localhost:${PORT}`));
