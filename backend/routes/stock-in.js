const { authenticate, authorize } = require('../middleware/auth');
const db = require('../config/db');
const router = require('express').Router();

// ✅ GET: ดึงรายการรออนุมัติ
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
    console.error('Error fetching pending requests:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลได้' });
  }
});

// ✅ GET: รายละเอียดคำขอรออนุมัติ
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
        p.price + 0 as price,
        siri.quantity + 0 as quantity,
        siri.unit_price + 0 as unit_price
      FROM stock_in_request_items siri
      JOIN products p ON siri.product_id = p.id
      WHERE siri.request_id = ?
    `, [req.params.id]);

    res.json({ request: request[0], items });
  } catch (err) {
    console.error('Error fetching request detail:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดรายละเอียดได้' });
  }
});


// ✅ PUT: อนุมัติคำขอ
router.put('/approve/:id', authenticate, authorize('owner'), async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [request] = await connection.execute(
      'SELECT * FROM stock_in_requests WHERE id = ? AND status = "pending"',
      [req.params.id]
    );
    if (request.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'ไม่พบรายการที่รอการอนุมัติ' });
    }

    const [items] = await connection.execute(`
      SELECT 
        siri.product_id,
        siri.quantity,
        siri.unit_price,
        p.id AS product_exists
      FROM stock_in_request_items siri
      LEFT JOIN products p ON siri.product_id = p.id
      WHERE siri.request_id = ?
    `, [req.params.id]);

    const missing = items.filter(i => !i.product_exists);
    if (missing.length > 0) {
      const ids = missing.map(i => i.product_id).join(', ');
      await connection.rollback();
      return res.status(400).json({ message: `ไม่พบสินค้าในระบบ: product_id ${ids}` });
    }

    // ✅ อัปเดตสถานะคำขอเป็น approved
    await connection.execute(
      'UPDATE stock_in_requests SET status = "approved", approved_by = ?, approved_at = NOW() WHERE id = ?',
      [req.user.id, req.params.id]
    );

    // ✅ เพิ่มสินค้าเข้าคลัง
    for (const item of items) {
      await connection.execute(
        'UPDATE products SET quantity = quantity + ? WHERE id = ?',
        [item.quantity, item.product_id]
      );

      await connection.execute(`
        INSERT INTO stock_in_items (product_id, quantity, unit_price, status, created_at)
        VALUES (?, ?, ?, 'approved', NOW())
      `, [item.product_id, item.quantity, item.unit_price]);
    }

    await connection.commit();
    res.json({ message: 'อนุมัติสำเร็จ' });
  } catch (err) {
    await connection.rollback();
    console.error('🔥 Backend error (approve):', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
  } finally {
    connection.release();
  }
});

// ✅ PUT: ปฏิเสธคำขอ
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
    console.error('🔥 Reject error:', err);
    res.status(500).json({ message: 'ไม่สามารถปฏิเสธได้' });
  }
});

// ✅ GET: ประวัติการอนุมัติ (แก้ไข query ให้ชัดขึ้น)
router.get('/history', authenticate, authorize('owner'), async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        sir.id,
        sir.status,
        sir.request_date,
        sir.approved_at,
        u1.name AS requested_by_name,
        u2.name AS approved_by_name
      FROM stock_in_requests sir
      JOIN users u1 ON sir.requested_by = u1.id
      LEFT JOIN users u2 ON sir.approved_by = u2.id
      WHERE sir.status IN ('approved', 'rejected')
      ORDER BY sir.approved_at DESC, sir.request_date DESC
    `);

    console.log('📜 Stock-in history:', rows.length, 'records');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching stock-in history:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลประวัติได้' });
  }
});

// ✅ POST: ส่งคำขอรับสินค้า
router.post('/request', authenticate, async (req, res) => {
  const { items } = req.body;
  const requested_by = req.user.id;
  const connection = await db.getConnection();

  try {
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'ไม่มีรายการสินค้า' });
    }

    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO stock_in_requests (requested_by, status, request_date) VALUES (?, "pending", NOW())',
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
    console.error('🔥 Request error:', err);
    res.status(500).json({ message: 'ส่งคำขอไม่สำเร็จ' });
  } finally {
    connection.release();
  }
});

// ✅ POST: เพิ่มสินค้าเข้าคลังโดยตรง (เจ้าของ)
router.post('/direct', authenticate, authorize('owner'), async (req, res) => {
  const { items } = req.body;
  const connection = await db.getConnection();

  try {
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'กรุณาระบุรายการสินค้า' });
    }

    await connection.beginTransaction();

    for (const item of items) {
      if (!item.product_id || !item.quantity || !item.unit_price) {
        await connection.rollback();
        return res.status(400).json({ message: 'ข้อมูลสินค้าไม่ครบถ้วน' });
      }

      const [product] = await connection.execute(
        'SELECT id FROM products WHERE id = ?',
        [item.product_id]
      );
      if (product.length === 0) {
        await connection.rollback();
        return res.status(400).json({ message: `ไม่พบสินค้า ID: ${item.product_id}` });
      }

      await connection.execute(
        'UPDATE products SET quantity = quantity + ? WHERE id = ?',
        [item.quantity, item.product_id]
      );

      await connection.execute(`
        INSERT INTO stock_in_items (product_id, quantity, unit_price, status, created_at)
        VALUES (?, ?, ?, 'approved', NOW())
      `, [item.product_id, item.quantity, item.unit_price]);
    }

    await connection.commit();
    res.status(201).json({ message: 'เพิ่มสินค้าเข้าคลังสำเร็จ' });
  } catch (err) {
    await connection.rollback();
    console.error('🔥 Error adding stock (direct):', err);
    res.status(500).json({ message: 'ไม่สามารถเพิ่มสินค้าได้' });
  } finally {
    connection.release();
  }
});

module.exports = router;
