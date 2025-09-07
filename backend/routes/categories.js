// backend/routes/categories.js
const express = require('express');
const db = require('../config/db');
const router = express.Router();

// GET: ดูทั้งหมด + นับจำนวนสินค้า
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT c.*, 
             (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
      FROM categories c
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST: เพิ่มประเภทใหม่
router.post('/', async (req, res) => {
  const { name, description } = req.body;
  try {
    await db.execute(
      'INSERT INTO categories (name, description) VALUES (?, ?)',
      [name, description || null]
    );
    res.status(201).json({ message: 'เพิ่มประเภทสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT: แก้ไข
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, description } = req.body;
  try {
    await db.execute(
      'UPDATE categories SET name = ?, description = ? WHERE id = ?',
      [name, description || null, id]
    );
    res.json({ message: 'อัปเดตประเภทสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE: ลบ (ต้องไม่มีสินค้าในประเภทนี้)
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const [products] = await db.execute('SELECT id FROM products WHERE category_id = ?', [id]);
    if (products.length > 0) {
      return res.status(400).json({ message: 'ไม่สามารถลบได้: มีสินค้าใช้ประเภทนี้อยู่' });
    }

    await db.execute('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ message: 'ลบประเภทสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;