// middleware/auth.js
const { verifyToken } = require('../lib/auth');
const { prepare } = require('../database/database');

function readToken(req){
  const h = req.headers.authorization || '';
  if(h.startsWith('Bearer ')) return h.slice(7).trim();
  return null;
}

// Luôn chạy: đọc token nếu có, gán req.user (có thể null)
function optionalAuth(req, _res, next){
  const t = readToken(req);
  const payload = t ? verifyToken(t) : null;
  req.user = null;
  if(payload){
    // Đối chiếu DB: tài khoản đã bị xóa thì token (hạn 30 ngày) không còn dùng được,
    // và quyền (admin/user) luôn lấy theo DB hiện tại thay vì theo giá trị cũ trong token.
    try{
      const row = prepare('SELECT id, username, role FROM users WHERE id = ?').get(payload.id);
      if(row) req.user = { ...payload, u: row.username, r: row.role };
    }catch(_){ req.user = null; }
  }
  next();
}

// Bắt buộc đăng nhập
function requireAuth(req, res, next){
  if(!req.user) return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn' });
  next();
}

// Chỉ quản trị viên (role = admin)
function requireAdmin(req, res, next){
  if(!req.user) return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn' });
  if(String(req.user.r || '').toLowerCase() !== 'admin') return res.status(403).json({ error: 'Chỉ quản trị viên mới có quyền này' });
  next();
}

module.exports = { optionalAuth, requireAuth, requireAdmin };