// backend/config/db.js
const mysql = require('mysql2');

// ใช้ Pool แทน Connection เดี่ยว
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// สร้าง connection จาก pool
const db = pool.promise();

console.log('ฝากบอกปีศาจด้วยว่าจิตวิญญาณกูไม่ขาย._.');

module.exports = db;