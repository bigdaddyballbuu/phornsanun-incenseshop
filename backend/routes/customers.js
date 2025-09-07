// backend/routes/customers.js
const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');
const router = require('express').Router();

// GET: ดึงรายการลูกค้าทั้งหมด
router.get('/', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  try {
    const search = req.query.search ? `%${req.query.search}%` : '%%';

    const [rows] = await db.execute(
      `SELECT * FROM customers 
       WHERE name LIKE ? OR phone LIKE ?
       ORDER BY id DESC`,
      [search, search] // ✅ ตอนนี้มี ? 2 ตัว → ใช้พารามิเตอร์ 2 ตัว
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST: เพิ่มลูกค้าใหม่
router.post('/', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  const { name, phone } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'กรุณากรอกชื่อลูกค้า' });
  }

  try {
    const [existing] = await db.execute('SELECT * FROM customers WHERE name = ?', [name]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'มีลูกค้าชื่อนี้อยู่แล้ว' });
    }

    const [result] = await db.execute(
      'INSERT INTO customers (name, phone) VALUES (?, ?)',
      [name, phone || null]
    );

    res.status(201).json({
      id: result.insertId,
      name,
      phone: phone || '',
      message: 'เพิ่มลูกค้าสำเร็จ'
    });
  } catch (err) {
    res.status(500).json({ message: 'เพิ่มไม่สำเร็จ', error: err.message });
  }
});

// PUT: อัปเดตข้อมูลลูกค้า
router.put('/:id', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  const { id } = req.params;
  const { name, phone } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'กรุณากรอกชื่อลูกค้า' });
  }

  try {
    const [customer] = await db.execute('SELECT * FROM customers WHERE id = ?', [id]);
    if (customer.length === 0) {
      return res.status(404).json({ message: 'ไม่พบลูกค้า' });
    }

    await db.execute('UPDATE customers SET name = ?, phone = ? WHERE id = ?', [name, phone || null, id]);
    res.json({ message: 'อัปเดตข้อมูลลูกค้าสำเร็จ', id, name, phone });
  } catch (err) {
    res.status(500).json({ message: 'อัปเดตไม่สำเร็จ', error: err.message });
  }
});

// DELETE: ลบลูกค้า
router.delete('/:id', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;

  try {
    const [customer] = await db.execute('SELECT * FROM customers WHERE id = ?', [id]);
    if (customer.length === 0) {
      return res.status(404).json({ message: 'ไม่พบลูกค้า' });
    }

    await db.execute('DELETE FROM customers WHERE id = ?', [id]);
    res.json({ message: 'ลบลูกค้าสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: 'ลบไม่สำเร็จ', error: err.message });
  }
});

module.exports = router;