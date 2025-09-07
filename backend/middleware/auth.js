// backend/middleware/auth.js
const jwt = require('jsonwebtoken');

// Middleware: ตรวจสอบ Token
const authenticate = (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'ต้องเข้าสู่ระบบก่อน' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(403).json({ message: 'โทเค็นไม่ถูกต้อง' });
  }
};

// Middleware: อนุญาตเฉพาะบทบาทที่กำหนด
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์ในการเข้าถึง' });
    }
    next();
  };
};

// ✅ Export ทั้งสองฟังก์ชัน
module.exports = { authenticate, authorize };