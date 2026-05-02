const express = require('express');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, requireAdmin);

const STATE_FILE = path.join(__dirname, '..', 'data', 'state.json');
const ANNOTATIONS_DIR = path.join(__dirname, '..', 'data', 'annotations');
const RAW_DIR = path.join(__dirname, '..', 'data', 'raw_documents');

function readState() {
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
}

// GET /api/admin/logs — activity log
router.get('/logs', (req, res) => {
  const state = readState();
  const logs = [...(state.logs || [])].reverse(); // newest first
  res.json({ logs });
});

// GET /api/admin/stats — overview stats per user
router.get('/stats', (req, res) => {
  const state = readState();
  const rawFiles = fs.existsSync(RAW_DIR)
    ? fs.readdirSync(RAW_DIR).filter(f => /\.(jpg|jpeg|png|bmp|webp|pdf)$/i.test(f))
    : [];

  const stats = Object.entries(state.completed || {}).map(([username, completed]) => ({
    username,
    annotated: completed.length,
    total: rawFiles.length,
    percent: rawFiles.length ? Math.round((completed.length / rawFiles.length) * 100) : 0,
  }));

  res.json({ stats, totalFiles: rawFiles.length });
});

// GET /api/admin/download — zip all annotations and stream to client
router.get('/download', (req, res) => {
  if (!fs.existsSync(ANNOTATIONS_DIR)) {
    return res.status(404).json({ error: 'No annotations found' });
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="annotations.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', err => {
    console.error('Archive error:', err);
    res.status(500).end();
  });

  archive.pipe(res);
  archive.directory(ANNOTATIONS_DIR, 'annotations');

  // Also include state.json in the zip
  if (fs.existsSync(STATE_FILE)) {
    archive.file(STATE_FILE, { name: 'state.json' });
  }

  archive.finalize();
});

module.exports = router;
