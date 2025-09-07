// backend/routes/employees.js
const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');
const bcrypt = require('bcryptjs');
const router = require('express').Router();

// GET: ดึงข้อมูลพนักงานทั้งหมด (เฉพาะ owner)
router.get('/', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id, username, name, role, created_at FROM users ORDER BY created_at DESC'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST: เพิ่มพนักงานใหม่
router.post('/', authenticate, authorize('owner'), async (req, res) => {
  const { username, password, name, role } = req.body;

  // ตรวจสอบข้อมูล
  if (!username || !password || !name || !role) {
    return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
  }

  if (!['staff_sales', 'staff_inventory', 'owner'].includes(role)) {
    return res.status(400).json({ message: 'บทบาทไม่ถูกต้อง' });
  }

  try {
    // ตรวจสอบว่า username ซ้ำหรือไม่
    const [existing] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' });
    }

    // เข้ารหัสรหัสผ่าน
    const hashedPassword = await bcrypt.hash(password, 10);

    // เพิ่มพนักงาน
    const [result] = await db.execute(
      'INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)',
      [username, hashedPassword, name, role]
    );

    res.status(201).json({
      message: 'เพิ่มพนักงานสำเร็จ',
      userId: result.insertId,
      username,
      name,
      role
    });
  } catch (err) {
    console.error('❌ เพิ่มพนักงานไม่สำเร็จ:', err);
    res.status(500).json({ message: 'เพิ่มพนักงานไม่สำเร็จ', error: err.message });
  }
});

// PUT: อัปเดตข้อมูลพนักงาน
router.put('/:id', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;
  const { name, role } = req.body;

  if (!name || !role) {
    return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
  }

  if (!['staff_sales', 'staff_inventory', 'owner'].includes(role)) {
    return res.status(400).json({ message: 'บทบาทไม่ถูกต้อง' });
  }

  try {
    const [user] = await db.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (user.length === 0) {
      return res.status(404).json({ message: 'ไม่พบพนักงาน' });
    }

    await db.execute('UPDATE users SET name = ?, role = ? WHERE id = ?', [name, role, id]);

    res.json({ message: 'อัปเดตข้อมูลพนักงานสำเร็จ', id, name, role });
  } catch (err) {
    res.status(500).json({ message: 'อัปเดตไม่สำเร็จ', error: err.message });
  }
});

// DELETE: ลบพนักงาน
router.delete('/:id', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;

  try {
    const [user] = await db.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (user.length === 0) {
      return res.status(404).json({ message: 'ไม่พบพนักงาน' });
    }

    // ห้ามลบตัวเอง
    if (id == req.user.id) {
      return res.status(400).json({ message: 'ไม่สามารถลบตัวเองได้' });
    }

    await db.execute('DELETE FROM users WHERE id = ?', [id]);
    res.json({ message: 'ลบพนักงานสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: 'ลบไม่สำเร็จ', error: err.message });
  }
});

module.exports = router;