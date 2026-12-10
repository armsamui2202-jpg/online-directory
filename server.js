require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const uploadDir = path.join(ROOT, 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
const db = new Database(path.join(ROOT, 'data', 'directory.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS people (
 id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, phone TEXT DEFAULT '', category TEXT DEFAULT '',
 details TEXT DEFAULT '', photo TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 code TEXT DEFAULT '', nickname TEXT DEFAULT '', line_id TEXT DEFAULT '', unit TEXT DEFAULT '', position TEXT DEFAULT '', status TEXT DEFAULT 'พร้อมปฏิบัติงาน'
);`);
// Add V2 columns safely when upgrading an existing V1/V2 database.
const existingCols = new Set(db.prepare('PRAGMA table_info(people)').all().map(c => c.name));
for (const [name, type] of Object.entries({code:'TEXT DEFAULT \'\'', nickname:'TEXT DEFAULT \'\'', line_id:'TEXT DEFAULT \'\'', unit:'TEXT DEFAULT \'\'', position:'TEXT DEFAULT \'\'', status:"TEXT DEFAULT 'พร้อมปฏิบัติงาน'"})) {
  if (!existingCols.has(name)) db.exec(`ALTER TABLE people ADD COLUMN ${name} ${type}`);
}
const production = process.env.NODE_ENV === 'production';
if (production && (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD.length < 12)) {
  throw new Error('Set ADMIN_USERNAME, ADMIN_PASSWORD (at least 12 characters), and SESSION_SECRET in Render Environment.');
}
const adminName = process.env.ADMIN_USERNAME || 'admin';
const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
const hash = bcrypt.hashSync(adminPassword, 12);
const oldAdmin = db.prepare('SELECT id FROM admins WHERE username=?').get(adminName);
if (oldAdmin) db.prepare('UPDATE admins SET password_hash=? WHERE id=?').run(hash, oldAdmin.id);
else db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)').run(adminName, hash);

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({ secret: process.env.SESSION_SECRET || 'local-development-only-secret-change-this', resave:false, saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:'lax',secure:production,maxAge:8*60*60*1000} }));
app.use(express.static(path.join(ROOT,'public')));
const storage = multer.diskStorage({destination:(_r,_f,cb)=>cb(null,uploadDir),filename:(_r,f,cb)=>cb(null,`${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(f.originalname).toLowerCase()}`)});
const upload = multer({storage,limits:{fileSize:3*1024*1024},fileFilter:(_r,f,cb)=>cb(null,/^image\/(jpeg|png|webp|gif)$/.test(f.mimetype))});
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
function requireAdmin(req,res,next){if(!req.session.adminId)return res.status(401).json({error:'กรุณาเข้าสู่ระบบผู้ดูแล'});next();}
const fields=['code','full_name','nickname','phone','line_id','unit','position','category','status','details'];
function values(body){return [clean(body.code,50),clean(body.full_name,150),clean(body.nickname,100),clean(body.phone,50),clean(body.line_id,100),clean(body.unit,150),clean(body.position,100),clean(body.category,100),clean(body.status,80)||'พร้อมปฏิบัติงาน',clean(body.details,1000)];}
app.get('/api/people',(req,res)=>{
 const q=clean(req.query.q,100), cat=clean(req.query.category,100);
 let sql='SELECT id,code,full_name,nickname,phone,line_id,unit,position,category,status,details,photo FROM people WHERE 1=1', args=[];
 if(q){sql+=' AND (code LIKE ? OR full_name LIKE ? OR nickname LIKE ? OR phone LIKE ? OR unit LIKE ? OR category LIKE ?)';args.push(...Array(6).fill(`%${q}%`));}
 if(cat && cat!=='ทั้งหมด'){sql+=' AND category=?';args.push(cat);}
 sql+=' ORDER BY CASE WHEN code LIKE \'TAPEE%\' THEN 0 ELSE 1 END, code, full_name';
 res.json(db.prepare(sql).all(...args));
});
app.post('/api/login',(req,res)=>{const u=clean(req.body.username,80),p=String(req.body.password||'');const a=db.prepare('SELECT * FROM admins WHERE username=?').get(u);if(!a||!bcrypt.compareSync(p,a.password_hash))return res.status(401).json({error:'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'});req.session.regenerate(err=>{if(err)return res.status(500).json({error:'เข้าสู่ระบบไม่สำเร็จ'});req.session.adminId=a.id;res.json({ok:true});});});
app.get('/api/me',(req,res)=>res.json({authenticated:!!req.session.adminId}));
app.post('/api/logout',(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.post('/api/people',requireAdmin,upload.single('photo'),(req,res)=>{const v=values(req.body);if(!v[1])return res.status(400).json({error:'กรุณากรอกชื่อ-นามสกุล'});const info=db.prepare('INSERT INTO people(code,full_name,nickname,phone,line_id,unit,position,category,status,details,photo) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(...v,req.file?`/uploads/${req.file.filename}`:'');res.json({id:info.lastInsertRowid});});
app.put('/api/people/:id',requireAdmin,upload.single('photo'),(req,res)=>{const id=Number(req.params.id),old=db.prepare('SELECT * FROM people WHERE id=?').get(id);if(!old)return res.status(404).json({error:'ไม่พบรายชื่อ'});const v=values(req.body);if(!v[1])return res.status(400).json({error:'กรุณากรอกชื่อ-นามสกุล'});const photo=req.file?`/uploads/${req.file.filename}`:old.photo;db.prepare('UPDATE people SET code=?,full_name=?,nickname=?,phone=?,line_id=?,unit=?,position=?,category=?,status=?,details=?,photo=? WHERE id=?').run(...v,photo,id);res.json({ok:true});});
app.delete('/api/people/:id',requireAdmin,(req,res)=>{const id=Number(req.params.id),p=db.prepare('SELECT photo FROM people WHERE id=?').get(id);if(!p)return res.status(404).json({error:'ไม่พบรายชื่อ'});db.prepare('DELETE FROM people WHERE id=?').run(id);if(p.photo){const file=path.join(ROOT,'public',p.photo.replace(/^\//,''));if(file.startsWith(uploadDir)&&fs.existsSync(file))fs.unlinkSync(file);}res.json({ok:true});});
app.post('/api/people/import',requireAdmin,(req,res)=>{const rows=Array.isArray(req.body.people)?req.body.people.slice(0,1000):[];if(!rows.length)return res.status(400).json({error:'ไม่พบข้อมูลสำหรับนำเข้า'});const insert=db.prepare('INSERT INTO people(code,full_name,nickname,phone,line_id,unit,position,category,status,details) VALUES(?,?,?,?,?,?,?,?,?,?)');const run=db.transaction(items=>{let n=0;for(const x of items){const v=values(x);if(v[1]){insert.run(...v);n++;}}return n;});res.json({ok:true,imported:run(rows)});});
app.listen(PORT,()=>console.log(`ONLINE DIRECTORY RVR TAPEE running on port ${PORT}`));
