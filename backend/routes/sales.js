// backend/routes/sales.js
const express = require('express');
const { authenticate } = require('../middleware/auth');
const db = require('../config/db');
const router = express.Router();

// POST: บันทึกการขาย
router.post('/', authenticate, async (req, res) => {
  const { customer_id, items } = req.body;
  const created_by = req.user.id; // ✅ ดึงจาก token
  const connection = await db.getConnection();

  // ตรวจสอบบทบาท
  if (!['staff_sales', 'owner'].includes(req.user.role)) {
    await connection.release();
    return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ขายสินค้า' });
  }

  // ตรวจสอบข้อมูล
  if (!items || !Array.isArray(items) || items.length === 0) {
    await connection.release();
    return res.status(400).json({ message: 'กรุณาส่งรายการสินค้าที่ต้องการขาย' });
  }

  try {
    await connection.beginTransaction();

    // สร้างการขาย (ยอดรวมจะอัปเดตทีหลัง)
    const [saleResult] = await connection.execute(
      `INSERT INTO sales (customer_id, total_amount, created_by, payment_status) 
       VALUES (?, ?, ?, 'pending')`,
      [customer_id, 0, created_by]
    );

    const saleId = saleResult.insertId;
    let totalAmount = 0;

    // ประมวลผลแต่ละรายการ
    for (const item of items) {
      // ตรวจสอบข้อมูลรายการ
      if (!item.product_id || !item.quantity || item.quantity <= 0) {
        await connection.rollback();
        return res.status(400).json({ message: `ข้อมูลสินค้าไม่ถูกต้อง: ${item.product_id}` });
      }

      const [product] = await connection.execute(
        'SELECT price, quantity FROM products WHERE id = ?', [item.product_id]
      );

      if (product.length === 0) {
        await connection.rollback();
        return res.status(400).json({ message: `ไม่พบสินค้า ID: ${item.product_id}` });
      }

      const { price, quantity } = product[0];
      const itemPrice = item.price_per_unit || price;
      const totalItem = itemPrice * item.quantity;

      if (quantity < item.quantity) {
        await connection.rollback();
        return res.status(400).json({ message: `สต็อกไม่พอสำหรับ "${product[0].name}" (มี ${quantity} ชิ้น)` });
      }

      // ลดสต็อก
      await connection.execute(
        'UPDATE products SET quantity = quantity - ? WHERE id = ?', [item.quantity, item.product_id]
      );

      // เพิ่มรายการขาย
      await connection.execute(
        `INSERT INTO sale_items (sale_id, product_id, quantity, price_per_unit) 
         VALUES (?, ?, ?, ?)`,
        [saleId, item.product_id, item.quantity, itemPrice]
      );

      totalAmount += totalItem;
    }

    // อัปเดทยอดรวม
    await connection.execute('UPDATE sales SET total_amount = ? WHERE id = ?', [totalAmount, saleId]);

    await connection.commit();
    res.status(201).json({ 
      message: 'บันทึกการขายสำเร็จ', 
      saleId,
      totalAmount 
    });
  } catch (err) {
    await connection.rollback();
    console.error('❌ Sales Error:', err);
    res.status(500).json({ 
      message: 'บันทึกการขายไม่สำเร็จ', 
      error: err.message 
    });
  } finally {
    connection.release();
  }
});

module.exports = router;