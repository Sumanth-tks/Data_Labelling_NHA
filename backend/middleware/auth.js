const jwt = require('jsonwebtoken');

const JWT_SECRET = 'nha-hackathon-ps3-secret-2024';

const USERS = {
  user1: { password: 'pass1', role: 'annotator' },
  user2: { password: 'pass2', role: 'annotator' },
  user3: { password: 'pass3', role: 'annotator' },
  user4: { password: 'pass4', role: 'annotator' },
  user5: { password: 'pass5', role: 'annotator' },
  admin: { password: 'adminpass', role: 'admin' },
};

function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });

  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { verifyToken, requireAdmin, USERS, JWT_SECRET };
