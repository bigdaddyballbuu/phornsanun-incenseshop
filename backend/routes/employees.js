const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');
const bcrypt = require('bcryptjs');
const router = require('express').Router();

// GET: ดึงข้อมูลพนักงานทั้งหมด (เฉพาะ owner)
router.get('/', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        id, username, name, email, phone, address, role, created_at, status,
        CASE 
          WHEN id IN (SELECT DISTINCT employee_id FROM orders) THEN 0
          ELSE 1
        END as can_delete
      FROM users 
      ORDER BY created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST: เพิ่มพนักงานใหม่
router.post('/', authenticate, authorize('owner'), async (req, res) => {
  const { username, password, name, role, email, phone, address } = req.body;

  if (!username || !password || !name || !role) {
    return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' });
  }

  if (!['staff_sales', 'staff_inventory', 'owner'].includes(role)) {
    return res.status(400).json({ message: 'บทบาทไม่ถูกต้อง' });
  }

  try {
    const [existing] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await db.execute(
      `INSERT INTO users (username, password, name, email, phone, address, role, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [username, hashedPassword, name, email || null, phone || null, address || null, role]
    );

    res.status(201).json({
      message: 'เพิ่มพนักงานสำเร็จ',
      id: result.insertId,
      username,
      name,
      email: email || null,
      phone: phone || null,
      address: address || null,
      role,
      status: 'active'
    });
  } catch (err) {
    console.error('❌ เพิ่มพนักงานไม่สำเร็จ:', err);
    res.status(500).json({ message: 'เพิ่มพนักงานไม่สำเร็จ', error: err.message });
  }
});

// PUT: อัปเดตข้อมูลพนักงาน
router.put('/:id', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;
  const { name, role, password, email, phone, address } = req.body;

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

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await db.execute(
        `UPDATE users 
         SET name = ?, role = ?, password = ?, email = ?, phone = ?, address = ? 
         WHERE id = ?`, 
        [name, role, hashedPassword, email || null, phone || null, address || null, id]
      );
    } else {
      await db.execute(
        `UPDATE users 
         SET name = ?, role = ?, email = ?, phone = ?, address = ? 
         WHERE id = ?`, 
        [name, role, email || null, phone || null, address || null, id]
      );
    }

    res.json({ 
      message: 'อัปเดตข้อมูลพนักงานสำเร็จ', 
      id, 
      name, 
      role, 
      email: email || null, 
      phone: phone || null, 
      address: address || null 
    });
  } catch (err) {
    res.status(500).json({ message: 'อัปเดตไม่สำเร็จ', error: err.message });
  }
});

// PUT: อัปเดตสถานะพนักงาน (เปิด/ปิดการใช้งาน)
router.put('/:id/status', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
  }

  try {
    const [user] = await db.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (user.length === 0) {
      return res.status(404).json({ message: 'ไม่พบพนักงาน' });
    }

    // ห้ามปิดการใช้งานตัวเอง
    if (id == req.user.id) {
      return res.status(400).json({ message: 'ไม่สามารถปิดการใช้งานตัวเองได้' });
    }

    await db.execute('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    res.json({ 
      message: `${status === 'active' ? 'เปิด' : 'ปิด'}การใช้งานพนักงานสำเร็จ`, 
      id, 
      status 
    });
  } catch (err) {
    res.status(500).json({ message: 'อัปเดตสถานะไม่สำเร็จ', error: err.message });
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

    // ตรวจสอบว่าสามารถลบได้หรือไม่
    const [orders] = await db.execute(
      'SELECT COUNT(*) as count FROM orders WHERE employee_id = ?', 
      [id]
    );

    await db.execute('DELETE FROM users WHERE id = ?', [id]);
    res.json({ message: 'ลบพนักงานสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: 'ลบไม่สำเร็จ', error: err.message });
  }
});

module.exports = router;
