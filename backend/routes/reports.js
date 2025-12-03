const { authenticate } = require('../middleware/auth');
const db = require('../config/db');
const router = require('express').Router();

// ✅ Dashboard
router.get('/dashboard', authenticate, async (req, res) => {
  try {
    // ตรวจสอบ user
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'กรุณาเข้าสู่ระบบ'
      });
    }

    const connection = await db.getConnection();

    try {
      // จำนวนสินค้าทั้งหมด
      const [totalProducts] = await connection.execute('SELECT COUNT(*) as count FROM products');

      // ยอดขายวันนี้
      const [todaySales] = await connection.execute(`
        SELECT IFNULL(SUM(total_amount), 0) as total 
        FROM sales 
        WHERE DATE(sale_date) = CURDATE()
      `);

      // ยอดขายเดือนนี้
      const [monthlySales] = await connection.execute(`
        SELECT IFNULL(SUM(total_amount), 0) as total 
        FROM sales 
        WHERE YEAR(sale_date) = YEAR(CURDATE()) AND MONTH(sale_date) = MONTH(CURDATE())
      `);

      // ยอดรวมสต็อก
      const [totalQty] = await connection.execute('SELECT COALESCE(SUM(quantity), 0) as total FROM products');

      // จำนวนคำสั่งซื้อ
      const [totalOrders] = await connection.execute(`SELECT COUNT(*) as count FROM sales`);

      // จำนวนลูกค้า
      const [totalCustomers] = await connection.execute(`SELECT COUNT(*) as count FROM customers`);

      // Top 5 สินค้าขายดี
      const [topProducts] = await connection.execute(`
        SELECT 
          p.name,
          SUM(si.quantity) as total_quantity,
          SUM(si.quantity * si.price_per_unit) as total_revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        GROUP BY p.id, p.name
        ORDER BY total_quantity DESC
        LIMIT 5
      `);

      // ลูกค้าใหม่ล่าสุด
      const [newCustomers] = await connection.execute(`
        SELECT id, name, phone, created_at 
        FROM customers 
        ORDER BY created_at DESC 
        LIMIT 5
      `);

      // ลูกค้าประจำ
      const [loyalCustomers] = await connection.execute(`
        SELECT 
          c.id as customer_id,
          c.name,
          COUNT(s.id) as order_count,
          SUM(s.total_amount) as total_spent
        FROM customers c
        JOIN sales s ON c.id = s.customer_id
        GROUP BY c.id, c.name
        HAVING order_count > 1
        ORDER BY total_spent DESC
        LIMIT 5
      `);

      // ยอดขายรายวัน (7 วัน)
      const [dailySales] = await connection.execute(`
        SELECT 
          DATE(sale_date) as date,
          SUM(total_amount) as total
        FROM sales
        WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
        GROUP BY DATE(sale_date)
        ORDER BY sale_date
      `);

      // ยอดขายรายเดือน (6 เดือน)
      const [monthlySalesData] = await connection.execute(`
        SELECT 
          DATE_FORMAT(sale_date, '%Y-%m') as month,
          SUM(total_amount) as total
        FROM sales
        WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
        GROUP BY DATE_FORMAT(sale_date, '%Y-%m')
        ORDER BY month
      `);

      // รับสินค้าเข้าล่าสุด
      const [recentStockIn] = await connection.execute(`
        SELECT 
          si.id,
          p.name as product_name,
          si.quantity,
          si.unit_price,
          si.created_at
        FROM stock_in_items si
        JOIN products p ON si.product_id = p.id
        ORDER BY si.created_at DESC
        LIMIT 5
      `);

      // สินค้าใกล้หมด
      const [lowStockProducts] = await connection.execute(`
        SELECT id, name, quantity 
        FROM products 
        WHERE quantity < 10 
        ORDER BY quantity ASC
      `);

      const response = {
        success: true,
        summary: {
          todaySales: todaySales[0] ? parseFloat(todaySales[0].total) : 0,
          monthlySales: monthlySales[0] ? parseFloat(monthlySales[0].total) : 0,
          totalOrders: totalOrders[0]?.count || 0,
          totalCustomers: totalCustomers[0]?.count || 0,
          totalProducts: totalProducts[0]?.count || 0,
          totalQuantity: totalQty[0]?.total || 0
        },
        topProducts: topProducts || [],
        newCustomers: newCustomers || [],
        loyalCustomers: loyalCustomers || [],
        dailySales: dailySales || [],
        monthlySales: monthlySalesData || [],
        recentStockIn: recentStockIn || [],
        lowStockProducts: lowStockProducts || []
      };

      res.json(response);

    } catch (dbErr) {
      console.error('Database Error:', dbErr);
      throw new Error('เกิดข้อผิดพลาดในการดึงข้อมูล');
    } finally {
      connection.release();
    }

  } catch (err) {
    console.error('Dashboard Error:', err);
    res.status(500).json({
      success: false,
      message: 'ไม่สามารถโหลดข้อมูลได้',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// ✅ รายงานรวมเจ้าของร้าน (อัปเดตใหม่)
router.get('/sales-summary', authenticate, async (req, res) => {
  try {
    const { period, startDate, endDate } = req.query;
    let dateCondition = '';

    if (period === 'custom' && startDate && endDate) {
      dateCondition = `WHERE DATE(s.sale_date) BETWEEN '${startDate}' AND '${endDate}'`;
    } else if (period === 'today' || period === 'daily') {
      dateCondition = "WHERE DATE(s.sale_date) = CURDATE()";
    } else if (period === 'weekly') {
      dateCondition = "WHERE s.sale_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)";
    } else if (period === 'monthly') {
      dateCondition = "WHERE YEAR(s.sale_date) = YEAR(CURDATE()) AND MONTH(s.sale_date) = MONTH(CURDATE())";
    } else if (period === 'yearly') {
      dateCondition = "WHERE YEAR(s.sale_date) = YEAR(CURDATE())";
    }


    console.log('SQL condition:', dateCondition); // เพิ่ม log เพื่อ debug

    // ยอดขายรวม
    const [result] = await db.execute(`
      SELECT 
        COUNT(*) as totalSales,
        COALESCE(SUM(total_amount), 0) as totalRevenue,
        COALESCE(AVG(total_amount), 0) as avgOrderValue
      FROM sales s
      ${dateCondition}
    `);

    // รายการขายล่าสุด
    const [recent] = await db.execute(`
      SELECT 
        s.id, 
        s.total_amount, 
        s.sale_date, 
        c.name as customer_name,
        (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as item_count
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      ${dateCondition}
      ORDER BY s.sale_date DESC
      LIMIT 10
    `);

    res.json({
      totalSales: result[0].totalSales,
      totalRevenue: parseFloat(result[0].totalRevenue),
      avgOrderValue: parseFloat(result[0].avgOrderValue),
      recentSales: recent
    });
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ message: err.message });
  }
});


// ✅ รายงานสินค้าคงคลัง
router.get('/inventory-summary', authenticate, async (req, res) => {
  try {
    const [total] = await db.execute('SELECT COUNT(*) as totalProducts FROM products');
    const [lowStock] = await db.execute('SELECT COUNT(*) as lowStockCount FROM products WHERE quantity < 10');
    const [totalQty] = await db.execute('SELECT COALESCE(SUM(quantity), 0) as totalQuantity FROM products');

    res.json({
      totalProducts: total[0].totalProducts,
      lowStockCount: lowStock[0].lowStockCount,
      totalQuantity: totalQty[0].totalQuantity
    });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลสินค้าได้', error: err.message });
  }
});

// ✅ รายงานพนักงานขาย
router.get('/staff/sales', authenticate, async (req, res) => {
  try {
    const [recent] = await db.execute(`
      SELECT 
        s.id, 
        s.total_amount, 
        s.sale_date, 
        c.name as customer_name,
        (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as item_count
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      ORDER BY s.sale_date DESC
      LIMIT 10
    `);

    res.json({
      totalSales: recent.length,
      recentSales: recent,
    });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลรายงานได้', error: err.message });
  }
});

// ✅ รายงานพนักงานคลัง
router.get('/staff/inventory', authenticate, async (req, res) => {
  try {
    const [total] = await db.execute('SELECT COUNT(*) as totalProducts FROM products');
    const [lowStock] = await db.execute('SELECT COUNT(*) as lowStockCount FROM products WHERE quantity < 10');

    res.json({
      totalProducts: total[0].totalProducts,
      lowStockCount: lowStock[0].lowStockCount,
    });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลสินค้าได้', error: err.message });
  }
});

// backend/routes/reports.js
router.get('/top-products', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        p.id,
        p.name,
        SUM(s.quantity) as total_sold,
        SUM(s.quantity * s.price) as total_amount
      FROM sales s
      JOIN products p ON s.product_id = p.id
      GROUP BY p.id, p.name
      ORDER BY total_sold DESC
      LIMIT 5
    `);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสินค้าขายดีได้' });
  }
});


module.exports = router;
