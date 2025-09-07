// backend/routes/reports.js
const { authenticate } = require('../middleware/auth');
const db = require('../config/db');
const router = require('express').Router();

// ✅ เพิ่ม route ใหม่: /dashboard
router.get('/dashboard', authenticate, async (req, res) => {
  try {
    // จำนวนสินค้าทั้งหมด
    const [totalProducts] = await db.execute('SELECT COUNT(*) as count FROM products');

    // ยอดขายวันนี้
    const [todaySales] = await db.execute(`
      SELECT IFNULL(SUM(total_amount), 0) as total 
      FROM sales 
      WHERE DATE(sale_date) = CURDATE()
    `);

    // ยอดขายเดือนนี้
    const [monthlySales] = await db.execute(`
      SELECT IFNULL(SUM(total_amount), 0) as total 
      FROM sales 
      WHERE YEAR(sale_date) = YEAR(CURDATE()) AND MONTH(sale_date) = MONTH(CURDATE())
    `);

    // ยอดรวมสต็อกทั้งหมด
    const [totalQty] = await db.execute('SELECT COALESCE(SUM(quantity), 0) as total FROM products');

    // จำนวนคำสั่งซื้อทั้งหมด
    const [totalOrders] = await db.execute(`
      SELECT COUNT(*) as count FROM sales
    `);

    // จำนวนลูกค้าทั้งหมด
    const [totalCustomers] = await db.execute(`
      SELECT COUNT(*) as count FROM customers
    `);

    // สินค้าขายดี Top 5
    const [topProducts] = await db.execute(`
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

    // ลูกค้าใหม่ 5 คนล่าสุด
    const [newCustomers] = await db.execute(`
      SELECT id, name, phone, created_at 
      FROM customers 
      ORDER BY created_at DESC 
      LIMIT 5
    `);

    // ลูกค้าประจำ (ซื้อมากกว่า 2 ครั้ง)
    const [loyalCustomers] = await db.execute(`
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

    // ยอดขายรายวัน (7 วันล่าสุด)
    const [dailySales] = await db.execute(`
      SELECT 
        DATE(sale_date) as date,
        SUM(total_amount) as total
      FROM sales
      WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY DATE(sale_date)
      ORDER BY sale_date
    `);

    // ยอดขายรายเดือน (6 เดือนล่าสุด)
    const [monthlySalesData] = await db.execute(`
      SELECT 
        DATE_FORMAT(sale_date, '%Y-%m') as month,
        SUM(total_amount) as total
      FROM sales
      WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
      GROUP BY DATE_FORMAT(sale_date, '%Y-%m')
      ORDER BY month
    `);

    // รายการรับเข้าล่าสุด
    const [recentStockIn] = await db.execute(`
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
    const [lowStockProducts] = await db.execute(`
      SELECT id, name, quantity 
      FROM products 
      WHERE quantity < 10 
      ORDER BY quantity ASC
    `);

    // ✅ ส่งข้อมูลกลับอย่างปลอดภัย
    res.json({
      summary: {
        todaySales: todaySales[0] ? parseFloat(todaySales[0].total) : 0,
        monthlySales: monthlySales[0] ? parseFloat(monthlySales[0].total) : 0,
        totalOrders: totalOrders[0] ? totalOrders[0].count : 0,
        totalCustomers: totalCustomers[0] ? totalCustomers[0].count : 0,
        totalProducts: totalProducts[0].count, // ✅ ใช้ .count ไม่ใช่ .total
        totalQuantity: totalQty[0].total     
      },
      topProducts: topProducts || [],
      newCustomers: newCustomers || [],
      loyalCustomers: loyalCustomers || [],
      dailySales: dailySales || [],
      monthlySales: monthlySalesData || [],
      recentStockIn: recentStockIn || [],
      lowStockProducts: lowStockProducts || []
    });

  } catch (err) {
    console.error('Dashboard Error:', err);
    res.status(500).json({ 
      message: 'ไม่สามารถโหลดข้อมูลได้', 
      error: err.message 
    });
  }
});

// รายงานรวมสำหรับเจ้าของร้าน
router.get('/sales-summary', authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(`
      SELECT 
        COUNT(*) as totalSales,
        COALESCE(SUM(total_amount), 0) as totalRevenue
      FROM sales
    `);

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
      totalSales: result[0].totalSales,
      totalRevenue: parseFloat(result[0].totalRevenue),
      recentSales: recent
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// รายงานสินค้าคงคลัง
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

// รายงานสำหรับพนักงานขาย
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

// รายงานสำหรับพนักงานคลัง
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

module.exports = router;