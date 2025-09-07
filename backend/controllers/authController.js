const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// สมัครสมาชิก
exports.register = async (req, res) => {
  const { username, password, name, email, phone, address, role } = req.body;
  try {
    const [existing] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
    if (existing.length > 0) return res.status(400).json({ message: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' });

    const hashed = await bcrypt.hash(password, 10);
    await db.execute(
      `INSERT INTO users (username, password, name, email, phone, address, role) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [username, hashed, name, email, phone, address, role]
    );
    res.status(201).json({ message: 'สมัครสมาชิกสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// เข้าสู่ระบบ
exports.login = async (req, res) => {
  const { username, password } = req.body;

  try {
    const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({ token, user: { id: user.id, username: user.username, name: user.name, role: user.role } });
  } catch (err) {
    res.status(500).json({ message: 'เข้าสู่ระบบไม่สำเร็จ', error: err.message });
  }
  // backend/controllers/authController.js
  if (!process.env.JWT_SECRET) {
    console.error('❌ JWT_SECRET ไม่ถูกตั้งค่าใน .env');
    process.exit(1);
  }

if (!process.env.JWT_SECRET) {
  return res.status(500).json({ message: 'JWT_SECRET ไม่ถูกตั้งค่า' });
}
};