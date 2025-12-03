// backend/routes/customers.js
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');

/**
 * GET /api/customers
 * ดึงรายการลูกค้าทั้งหมด (สามารถค้นหาได้)
 */
router.get('/', authenticate, async (req, res) => {
  const { search } = req.query;
  let query = `
    SELECT 
      c.*,
      (SELECT COUNT(*) FROM orders WHERE customer_id = c.id) AS order_count,
      CASE WHEN (SELECT COUNT(*) FROM orders WHERE customer_id = c.id) = 0 THEN 1 ELSE 0 END AS can_delete
    FROM customers c
  `;
  
  const values = [];
  if (search) {
    query += ' WHERE c.name LIKE ? OR c.phone LIKE ?';
    const likeSearch = `%${search}%`;
    values.push(likeSearch, likeSearch);
  }
  
  query += ' ORDER BY c.created_at DESC';

  try {
    const [results] = await db.execute(query, values);

    // แปลง can_delete เป็น boolean
    const customers = results.map(customer => ({
      ...customer,
      can_delete: Boolean(customer.can_delete),
      status: customer.status || 'active' // กรณีไม่มีคอลัมน์ status
    }));

    res.json(customers);
  } catch (err) {
    console.error('Error fetching customers:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลลูกค้าได้' });
  }
});

/**
 * POST /api/customers
 * เพิ่มลูกค้าใหม่
 */
router.post('/', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  const { name, phone } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'กรุณากรอกชื่อลูกค้า' });
  }

  const trimmedName = name.trim();

  try {
    // ตรวจสอบชื่อซ้ำ
    const [existing] = await db.execute('SELECT id FROM customers WHERE name = ?', [trimmedName]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'มีลูกค้าชื่อนี้อยู่แล้ว' });
    }

    // เพิ่มลูกค้าใหม่ (status default เป็น 'active')
    const [result] = await db.execute(
      'INSERT INTO customers (name, phone, status) VALUES (?, ?, ?)',
      [trimmedName, phone || null, 'active']
    );

    res.status(201).json({
      id: result.insertId,
      name: trimmedName,
      phone: phone || '',
      status: 'active',
      can_delete: true,
      message: 'เพิ่มลูกค้าสำเร็จ'
    });
  } catch (err) {
    console.error('Error creating customer:', err);
    res.status(500).json({ message: 'เพิ่มลูกค้าไม่สำเร็จ', error: err.message });
  }
});

/**
 * PUT /api/customers/:id
 * อัปเดตข้อมูลลูกค้า
 */
router.put('/:id', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  const { id } = req.params;
  const { name, phone } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'กรุณากรอกชื่อลูกค้า' });
  }

  try {
    const [customer] = await db.execute('SELECT * FROM customers WHERE id = ?', [id]);
    if (customer.length === 0) {
      return res.status(404).json({ message: 'ไม่พบลูกค้า' });
    }

    await db.execute('UPDATE customers SET name = ?, phone = ? WHERE id = ?', [
      name.trim(),
      phone || null,
      id
    ]);

    res.json({
      message: 'อัปเดตข้อมูลลูกค้าสำเร็จ',
      id,
      name: name.trim(),
      phone: phone || ''
    });
  } catch (err) {
    console.error('Error updating customer:', err);
    res.status(500).json({ message: 'อัปเดตไม่สำเร็จ', error: err.message });
  }
});

/**
 * PUT /api/customers/:id/status
 * เปลี่ยนสถานะลูกค้า (active/inactive)
 */
router.put('/:id/status', authenticate, authorize('owner', 'staff_sales'), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ message: 'สถานะไม่ถูกต้อง (ต้องเป็น active หรือ inactive)' });
  }

  try {
    const [customer] = await db.execute('SELECT * FROM customers WHERE id = ?', [id]);
    if (customer.length === 0) {
      return res.status(404).json({ message: 'ไม่พบลูกค้า' });
    }

    await db.execute('UPDATE customers SET status = ? WHERE id = ?', [status, id]);

    res.json({ message: 'อัปเดตสถานะลูกค้าสำเร็จ' });
  } catch (err) {
    console.error('Error updating customer status:', err);
    res.status(500).json({ message: 'ไม่สามารถอัปเดตสถานะได้' });
  }
});

/**
 * DELETE /api/customers/:id
 * ลบลูกค้าถาวร (เฉพาะที่ยังไม่เคยสั่งซื้อ)
 */
router.delete('/:id', authenticate, authorize('owner'), async (req, res) => {
  const { id } = req.params;

  try {
    // ตรวจสอบว่าเคยมีคำสั่งซื้อหรือไม่
    const [orderCheck] = await db.execute('SELECT COUNT(*) as count FROM orders WHERE customer_id = ?', [id]);
    if (orderCheck[0].count > 0) {
      return res.status(400).json({ message: 'ไม่สามารถลบลูกค้าที่เคยมีคำสั่งซื้อแล้ว' });
    }

    const [result] = await db.execute('DELETE FROM customers WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'ไม่พบลูกค้า' });
    }

    res.json({ message: 'ลบลูกค้าถาวรสำเร็จ' });
  } catch (err) {
    console.error('Error deleting customer:', err);
    res.status(500).json({ message: 'ลบไม่สำเร็จ', error: err.message });
  }
});

module.exports = router;