# ONLINE DIRECTORY V2 – RVR TAPEE

เว็บไซต์รายชื่อบุคลากรแบบ Responsive สำหรับมือถือและคอมพิวเตอร์

## คุณสมบัติ
- บุคคลทั่วไปดูและค้นหารายชื่อได้โดยไม่ต้องสมัครสมาชิก
- Admin เท่านั้นที่เข้าสู่ระบบเพื่อเพิ่ม แก้ไข ลบข้อมูล
- เก็บรหัส TAPEE, ชื่อ-สกุล, นามเรียกขาน, เบอร์โทร, LINE ID, หน่วย/พื้นที่, ตำแหน่ง, หมวดหมู่, สถานะ, รายละเอียด และรูปภาพ
- นำเข้า/ส่งออก CSV ด้วย Excel ได้
- รองรับฐานข้อมูล SQLite เดิมและเพิ่มคอลัมน์ V2 อัตโนมัติ

## ติดตั้งบน Windows
1. ติดตั้ง Node.js 20 หรือใหม่กว่า
2. แตก ZIP แล้วเปิดโฟลเดอร์นี้
3. คัดลอก `.env.example` เป็น `.env`
4. แก้ `ADMIN_USERNAME`, `ADMIN_PASSWORD` และ `SESSION_SECRET` เป็นค่าของคุณเอง
5. เปิด Command Prompt ในโฟลเดอร์ แล้วรัน `npm install`
6. รัน `npm start`
7. เปิด `http://localhost:3000` และหน้า Admin ที่ `http://localhost:3000/admin.html`

## Deploy บน Render
- Build Command: `npm install`
- Start Command: `npm start`
- ตั้ง Environment Variables: `NODE_ENV=production`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (อย่างน้อย 12 ตัวอักษร), `SESSION_SECRET`
- ต้องเตรียม persistent disk ที่ mount ไปยังโฟลเดอร์ `data` และ `public/uploads` หรือย้ายฐานข้อมูล/รูปภาพไปบริการถาวรก่อนใช้ข้อมูลจริง เพราะ filesystem ของบริการฟรีอาจไม่เก็บไฟล์ไว้หลัง restart/redeploy
- Session store เริ่มต้นใช้ MemoryStore เหมาะสำหรับทดลองเท่านั้น ไม่เหมาะกับ production ที่มีผู้ใช้จริงจำนวนมาก

## ความปลอดภัย
- ห้ามอัปโหลด `.env`, `data/`, `node_modules/` หรือข้อมูลส่วนบุคคลจริงขึ้น public GitHub
- เปลี่ยนรหัสผ่าน Admin ที่เคยเผยในภาพหน้าจอทันที
- ทำ HTTPS และสำรองข้อมูลก่อนใช้งานจริง
