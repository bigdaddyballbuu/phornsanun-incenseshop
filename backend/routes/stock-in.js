// backend/routes/stock-in.js
const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');
const router = require('express').Router();

// GET: ดึงรายการรับสินค้าที่รอการอนุมัติ
router.get('/pending', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        sir.id,
        sir.requested_by,
        u.name as requested_by_name,
        sir.request_date
      FROM stock_in_requests sir
      JOIN users u ON sir.requested_by = u.id
      WHERE sir.status = 'pending'
      ORDER BY sir.request_date DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET: ดึงรายละเอียดรายการรับสินค้า
router.get('/pending/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [request] = await db.execute(
      'SELECT * FROM stock_in_requests WHERE id = ? AND status = "pending"',
      [req.params.id]
    );

    if (request.length === 0) {
      return res.status(404).json({ message: 'ไม่พบรายการที่รอการอนุมัติ' });
    }

    const [items] = await db.execute(`
      SELECT 
        siri.product_id,
        p.name as product_name,
        p.price,
        siri.quantity
      FROM stock_in_request_items siri
      JOIN products p ON siri.product_id = p.id
      WHERE siri.request_id = ?
    `, [req.params.id]);

    res.json({
      request: request[0],
      items
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT: อนุมัติการรับสินค้า + เพิ่มลงสต็อก
// อนุมัติคำขอรับเข้า
// backend/routes/stock-in.js
router.put('/approve/:id', authenticate, authorize('owner'), async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // ดึงคำขอและรายการสินค้า
    const [request] = await connection.execute(
      'SELECT * FROM stock_in_requests WHERE id = ? AND status = "pending"',
      [req.params.id]
    );

    if (request.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'ไม่พบรายการที่รอการอนุมัติ' });
    }

    const [items] = await connection.execute(
      'SELECT * FROM stock_in_request_items WHERE request_id = ?',
      [req.params.id]
    );

    // อัปเดตสถานะคำขอ
    await connection.execute(
      'UPDATE stock_in_requests SET status = "approved", approved_by = ?, approved_at = NOW() WHERE id = ?',
      [req.user.id, req.params.id]
    );

    // เพิ่มจำนวนสินค้าในคลัง
    for (const item of items) {
      await connection.execute(
        'UPDATE products SET quantity = quantity + ? WHERE id = ?',
        [item.quantity, item.product_id]
      );
    }

    await connection.commit();
    res.json({ message: 'อนุมัติสำเร็จ' });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ message: 'อนุมัติไม่สำเร็จ', error: err.message });
  } finally {
    connection.release();
  }
});

// ดึงรายการที่อนุมัติแล้ว
router.get('/approved', authenticate, async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        si.id,
        p.name as product_name,
        si.quantity,
        si.unit_price,
        si.approved_at
      FROM stock_in_items si
      JOIN products p ON si.product_id = p.id
      WHERE si.status = 'approved'
      ORDER BY si.approved_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT: ปฏิเสธการรับสินค้า
router.put('/reject/:id', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [result] = await db.execute(
      'UPDATE stock_in_requests SET status = "rejected", approved_by = ?, approved_at = NOW() WHERE id = ? AND status = "pending"',
      [req.user.id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({ message: 'ไม่สามารถปฏิเสธได้' });
    }

    res.json({ message: 'ปฏิเสธการรับสินค้าสำเร็จ' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/request', authenticate, async (req, res) => {
  const { items } = req.body;
  const requested_by = req.user.id;
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      'INSERT INTO stock_in_requests (requested_by, status) VALUES (?, "pending")',
      [requested_by]
    );
    const requestId = result.insertId;

    for (const item of items) {
      await connection.execute(
        'INSERT INTO stock_in_request_items (request_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
        [requestId, item.product_id, item.quantity, item.unit_price]
      );
    }

    await connection.commit();
    res.status(201).json({ message: 'ส่งคำขอเรียบร้อย', requestId });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ message: 'ส่งคำขอไม่สำเร็จ', error: err.message });
  } finally {
    connection.release();
  }
});

module.exports = router;