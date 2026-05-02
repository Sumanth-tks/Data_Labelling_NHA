const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/documents');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 5001;

const STATE_FILE = path.join(__dirname, 'data', 'state.json');
const RAW_DIR = path.join(__dirname, 'data', 'raw_documents');
const ANNOTATIONS_DIR = path.join(__dirname, 'data', 'annotations');

// Ensure required directories exist
[RAW_DIR, ANNOTATIONS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Initialise state file
if (!fs.existsSync(STATE_FILE)) {
  fs.writeFileSync(STATE_FILE, JSON.stringify({ completed: {}, logs: [] }, null, 2));
}

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve raw documents (protected by auth middleware inside the route)
app.use('/api/documents/file', express.static(RAW_DIR));

app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/admin', adminRoutes);

app.listen(PORT, () => {
  console.log(`Annotation backend running on http://localhost:${PORT}`);
});
