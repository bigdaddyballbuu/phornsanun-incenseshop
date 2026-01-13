# ระบบจัดการร้านธูปหอม (Incense Shop Management System)

เว็บแอปพลิเคชันสำหรับจัดการร้านค้าธูปหอม รองรับการจัดการสินค้า, สต็อก, พนักงาน, และดูรายงานยอดขาย พัฒนาด้วย MERN Stack (MySQL)

## 🛠️ เทคโนโลยีที่ใช้ (Tech Stack)

- **Frontend**: React.js, React Router, Axios, Chart.js
- **Backend**: Node.js, Express.js
- **Database**: MySQL
- **Authentication**: JWT (JSON Web Token)
- **File Storage**: Multer (Local storage in `uploads/`)

## 📋 สิ่งที่ต้องมี (Prerequisites)

- [Node.js](https://nodejs.org/) (แนะนำเวอร์ชัน 16 หรือ 18 ขึ้นไป)
- [MySQL Server](https://dev.mysql.com/downloads/mysql/)

## 🚀 วิธีการติดตั้งและเริ่มใช้งาน (Installation)

### 1. Clone โปรเจค

```bash
git clone https://github.com/your-username/incense-shop.git
cd incense-shop
```

### 2. ตั้งค่า Database

1.  สร้าง Database ใน MySQL ชื่อ `incense_shop` (หรือชื่อตามตกลง)
2.  นำเข้าตาราง (Tables) ตามโครงสร้างที่ออกแบบไว้ (User/Products/Sales/etc.)
    - _หมายเหตุ: หากมีไฟล์ .sql ให้ Import ไฟล์นั้นเข้า Database_

### 3. ติดตั้ง Dependencies และตั้งค่า Backend

```bash
cd backend
npm install
```

สร้างไฟล์ `.env` ในโฟลเดอร์ `backend` และใส่ค่าดังนี้:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=รหัสผ่านMySQLของคุณ
DB_NAME=incense_shop
JWT_SECRET=ใส่ข้อความลับสำหรับสร้างToken
```

### 4. ติดตั้ง Dependencies Frontend

เปิด Terminal ใหม่ แล้วเข้าไปที่โฟลเดอร์ frontend

```bash
cd frontend
npm install
```

## ▶️ การรันโปรเจค (Running the App)

ต้องรันทั้ง Backend และ Frontend พร้อมกัน (แนะนำให้เปิด 2 Terminals)

**Terminal 1 (Backend):**

```bash
cd backend
npm start
# หรือถ้าลง nodemon ไว้: npm run dev
```

_Backend จะทำงานที่: `http://localhost:5000`_

**Terminal 2 (Frontend):**

```bash
cd frontend
npm start
```

_Frontend จะเปิดขึ้นอัตโนมัติที่: `http://localhost:3000`_

## 📁 โครงสร้างโปรเจค (Project Structure)

```
incense-shop/
├── backend/            # ส่วนจัดการ Server และ Database API
│   ├── config/         # การเชื่อมต่อ Database
│   ├── controllers/    # Logic การทำงานต่างๆ
│   ├── routes/         # เส้นทาง API (Endpoints)
│   ├── uploads/        # ไฟล์รูปภาพที่อัปโหลด
│   └── server.js       # จุดเริ่มต้นของ Server
│
├── frontend/           # ส่วนหน้าเว็บ (React)
│   ├── public/
│   └── src/
│       ├── components/ # ชิ้นส่วนหน้าจอต่างๆ
│       ├── pages/      # หน้าหลักแต่ละหน้า
│       └── App.js      # จุดเริ่มต้นของ React App
```
