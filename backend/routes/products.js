// backend/routes/products.js
const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET: ดูสินค้าทั้งหมด
router.get('/', authenticate, async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT p.*, c.name as category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST: เพิ่มสินค้า
router.post('/', authenticate, async (req, res) => {
  const { product_code, name, price, quantity, category_id, image_url } = req.body;
  try {
    await db.execute(
      `INSERT INTO products (product_code, name, price, quantity, category_id, image_url, status) 
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [product_code, name, price, quantity, category_id || null, image_url]
    );
    res.status(201).json({ message: 'เพิ่มธูปสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT: แก้ไขสินค้า
router.put('/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const { product_code, name, price, quantity, category_id, image_url } = req.body;
  try {
    await db.execute(
      `UPDATE products 
       SET product_code = ?, name = ?, price = ?, quantity = ?, category_id = ?, image_url = ?
       WHERE id = ?`,
      [product_code, name, price, quantity, category_id || null, image_url, id]
    );
    res.json({ message: 'อัปเดตข้อมูลสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT: ปิดการใช้งาน
router.put('/deactivate/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await db.execute(
      'UPDATE products SET status = "inactive" WHERE id = ?', 
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'ไม่พบสินค้า' });
    }
    res.json({ message: 'ปิดการใช้งานสำเร็จ' });
  } catch (err) {
    console.error('Deactivate Error:', err);
    res.status(500).json({ message: 'ไม่สามารถปิดการใช้งานได้', error: err.message });
  }
});

// PUT: เปิดการใช้งาน
router.put('/activate/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await db.execute(
      'UPDATE products SET status = "active" WHERE id = ?', 
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'ไม่พบสินค้า' });
    }
    res.json({ message: 'เปิดการใช้งานสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถเปิดใช้งานได้', error: err.message });
  }
});

// DELETE: ลบธูป (ลบรายการขายที่เกี่ยวข้องด้วย)
router.delete('/:id', authenticate, async (req, res) => {
  const { id } = req.params;

  try {
    // เริ่ม transaction
    const connection = await db.getConnection();
    await connection.beginTransaction();

    // ลบรายการขายที่เกี่ยวข้อง
    await connection.execute('DELETE FROM sale_items WHERE product_id = ?', [id]);

    // ลบสินค้า
    const [result] = await connection.execute('DELETE FROM products WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'ไม่พบสินค้า' });
    }

    await connection.commit();
    res.json({ message: 'ลบธูปสำเร็จ' });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ message: 'ไม่สามารถลบได้', error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;