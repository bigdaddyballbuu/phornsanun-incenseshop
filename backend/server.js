require('dotenv').config();

const express = require('express');
const cors = require('cors');


const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// เส้นทาง API จะเพิ่มทีหลัง
app.get('/', (req, res) => {
  res.send('API ร้านธูปหอม ทำงานแล้ว!');
});

const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

const productRoutes = require('./routes/products');
app.use('/api/products', productRoutes);

const saleRoutes = require('./routes/sales');
app.use('/api/sales', saleRoutes);

const categoryRoutes = require('./routes/categories');
app.use('/api/categories', categoryRoutes);

const employeeRoutes = require('./routes/employees');
app.use('/api/employees', employeeRoutes);

const reportRoutes = require('./routes/reports');
app.use('/api/reports', reportRoutes);

// backend/server.js
const uploadRoutes = require('./routes/upload');
app.use('/api/upload', uploadRoutes);

// ให้บริการไฟล์ static
app.use('/uploads', express.static('uploads'));

const cartRoutes = require('./routes/cart');
app.use('/api/cart', cartRoutes);

const stockInRoutes = require('./routes/stock-in');
app.use('/api/stock-in', stockInRoutes);

const customerRoutes = require('./routes/customers');
app.use('/api/customers', customerRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`เซิร์ฟเวอร์เริ่มที่พอร์ต ${PORT}`);
});

