const express = require('express');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

const RAW_DIR = path.join(__dirname, '..', 'data', 'raw_documents');
const ANNOTATIONS_DIR = path.join(__dirname, '..', 'data', 'annotations');
const STATE_FILE = path.join(__dirname, '..', 'data', 'state.json');

const SUPPORTED_EXTS = ['.jpg', '.jpeg', '.png', '.bmp', '.webp', '.pdf'];

function readState() {
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
}

function writeState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function listRawFiles() {
  if (!fs.existsSync(RAW_DIR)) return [];
  return fs.readdirSync(RAW_DIR)
    .filter(f => SUPPORTED_EXTS.includes(path.extname(f).toLowerCase()))
    .sort();
}

function buildYamlData(annotations) {
  return annotations.map(box => {
    const entry = {
      h: Math.round(box.h),
      w: Math.round(box.w),
      x: Math.round(box.x),
      y: Math.round(box.y),
    };
    if (box.category === 'C3') {
      entry.type = box.type || 'text';
    }
    if (box.category === 'C4') {
      entry.type = 'erased';
    }
    if (box.category === 'C5') {
      entry.body_source = box.body_source || 'other';
      entry.header_source = box.header_source || 'other';
      entry.type = box.type || 'body';
    }
    if (box.category === 'C7') {
      entry.stretch_factor = parseFloat(box.stretch_factor) || 1.0;
      entry.type = 'irregular_spacing';
    }
    if (box.category === 'C9') {
      entry.type = box.type || 'amount';
      if (box.new !== undefined && box.new !== '') entry.new = box.new;
      if (box.old !== undefined && box.old !== '') entry.old = box.old;
    }
    return entry;
  });
}

// GET /api/documents/list — all files with completion status for this user
router.get('/list', (req, res) => {
  const { username } = req.user;
  const state = readState();
  const completed = state.completed[username] || [];
  const allFiles = listRawFiles();

  const files = allFiles.map((filename, index) => ({
    index,
    filename,
    isPDF: path.extname(filename).toLowerCase() === '.pdf',
    url: `/api/documents/file/${encodeURIComponent(filename)}`,
    isCompleted: completed.includes(filename),
  }));

  const firstUncompletedIndex = files.findIndex(f => !f.isCompleted);

  res.json({
    files,
    total: allFiles.length,
    firstUncompletedIndex: firstUncompletedIndex === -1 ? allFiles.length : firstUncompletedIndex,
  });
});

// GET /api/documents/next — returns the next file this user hasn't completed
router.get('/next', (req, res) => {
  const { username } = req.user;
  const state = readState();
  const completed = state.completed[username] || [];
  const allFiles = listRawFiles();
  const next = allFiles.find(f => !completed.includes(f));

  if (!next) {
    return res.json({ done: true, message: 'All documents annotated!' });
  }

  res.json({
    done: false,
    filename: next,
    isPDF: path.extname(next).toLowerCase() === '.pdf',
    url: `/api/documents/file/${encodeURIComponent(next)}`,
    totalAnnotated: completed.length,
    totalFiles: allFiles.length,
  });
});

// GET /api/documents/file/:filename — serves the actual file
router.get('/file/:filename', (req, res) => {
  const filename = decodeURIComponent(req.params.filename);
  const filePath = path.join(RAW_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }
  res.sendFile(filePath);
});

// GET /api/documents/progress — user's progress stats
router.get('/progress', (req, res) => {
  const { username } = req.user;
  const state = readState();
  const completed = state.completed[username] || [];
  const allFiles = listRawFiles();
  res.json({
    totalFiles: allFiles.length,
    totalAnnotated: completed.length,
    remaining: allFiles.length - completed.length,
    completedFiles: completed,
  });
});

// POST /api/documents/save — save annotation for one image / one PDF page
router.post('/save', (req, res) => {
  const { username } = req.user;
  const {
    originalFilename,
    pageFilename,
    isComplete,
    annotations,
    categoryId,
    isC8,
    isC10,
  } = req.body;

  if (!originalFilename || !pageFilename) {
    return res.status(400).json({ error: 'originalFilename and pageFilename required' });
  }

  const resolvedCategoryId = categoryId || (isC8 ? 'C8' : isC10 ? 'C10' : '');

  const jsonOutput = {
    link: `/api/documents/file/${encodeURIComponent(originalFilename)}`,
    file_name: pageFilename,
    Category_ID: resolvedCategoryId,
  };

  let yamlOutput = null;
  if (!isC8 && !isC10 && Array.isArray(annotations) && annotations.length > 0) {
    yamlOutput = yaml.dump(buildYamlData(annotations), { lineWidth: -1 });
  }

  const userDir = path.join(ANNOTATIONS_DIR, username);
  if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });

  const baseName = path.basename(pageFilename, path.extname(pageFilename));
  fs.writeFileSync(path.join(userDir, `${baseName}.json`), JSON.stringify(jsonOutput, null, 2));

  if (yamlOutput) {
    fs.writeFileSync(path.join(userDir, `${baseName}.yaml`), yamlOutput);
  } else {
    // Remove stale YAML when C8/C10 replaces a previous annotation
    const staleYaml = path.join(userDir, `${baseName}.yaml`);
    if (fs.existsSync(staleYaml)) fs.unlinkSync(staleYaml);
  }

  if (isComplete) {
    const state = readState();
    if (!state.completed[username]) state.completed[username] = [];
    if (!state.completed[username].includes(originalFilename)) {
      state.completed[username].push(originalFilename);
    }
    state.logs.push({
      username,
      originalFile: originalFilename,
      savedAs: pageFilename,
      categoryId: resolvedCategoryId,
      timestamp: new Date().toISOString(),
    });
    writeState(state);
  }

  res.json({ success: true });
});

// POST /api/documents/skip — skip current document (mark complete without annotation)
router.post('/skip', (req, res) => {
  const { username } = req.user;
  const { filename } = req.body;
  if (!filename) return res.status(400).json({ error: 'filename required' });

  const state = readState();
  if (!state.completed[username]) state.completed[username] = [];
  if (!state.completed[username].includes(filename)) {
    state.completed[username].push(filename);
  }
  state.logs.push({
    username,
    originalFile: filename,
    savedAs: null,
    categoryId: 'SKIPPED',
    timestamp: new Date().toISOString(),
  });
  writeState(state);

  res.json({ success: true });
});

module.exports = router;
