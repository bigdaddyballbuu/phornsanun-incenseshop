const express = require('express');
const router = express.Router();

// สามารถเพิ่ม endpoint cart ได้ในอนาคต
router.get('/', (req, res) => {
  res.json({ message: 'Cart API พร้อมใช้งาน' });
});

module.exports = router;