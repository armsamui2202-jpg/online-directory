require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const uploadDir = path.join(ROOT, "public", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });

const db = new Database(path.join(ROOT, "data", "directory.db"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  category TEXT DEFAULT '',
  details TEXT DEFAULT '',
  photo TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
const adminName = process.env.ADMIN_USERNAME || "admin";
const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const existing = db.prepare("SELECT id FROM admins WHERE username = ?").get(adminName);
if (!existing) {
  db.prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)")
    .run(adminName, bcrypt.hashSync(adminPassword, 12));
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(ROOT, "public")));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

function requireAdmin(req, res, next) {
  if (!req.session.adminId) return res.status(401).json({ error: "กรุณาเข้าสู่ระบบผู้ดูแล" });
  next();
}
function clean(v, max = 500) { return String(v || "").trim().slice(0, max); }

app.get("/api/people", (_req, res) => {
  const q = clean(_req.query.q, 100);
  const rows = q
    ? db.prepare(`SELECT id, full_name, phone, category, details, photo FROM people
                  WHERE full_name LIKE ? OR phone LIKE ? OR category LIKE ? ORDER BY full_name`)
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare("SELECT id, full_name, phone, category, details, photo FROM people ORDER BY full_name").all();
  res.json(rows);
});
app.post("/api/login", (req, res) => {
  const username = clean(req.body.username, 80);
  const password = String(req.body.password || "");
  const admin = db.prepare("SELECT * FROM admins WHERE username = ?").get(username);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "เข้าสู่ระบบไม่สำเร็จ" });
    req.session.adminId = admin.id;
    res.json({ ok: true });
  });
});
app.get("/api/me", (req, res) => res.json({ authenticated: !!req.session.adminId }));
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.post("/api/people", requireAdmin, upload.single("photo"), (req, res) => {
  const full_name = clean(req.body.full_name, 150);
  if (!full_name) return res.status(400).json({ error: "กรุณากรอกชื่อ-นามสกุล" });
  const photo = req.file ? `/uploads/${req.file.filename}` : "";
  const info = db.prepare(`INSERT INTO people (full_name, phone, category, details, photo)
    VALUES (?, ?, ?, ?, ?)`).run(full_name, clean(req.body.phone, 50), clean(req.body.category, 100), clean(req.body.details, 1000), photo);
  res.json({ id: info.lastInsertRowid });
});
app.put("/api/people/:id", requireAdmin, upload.single("photo"), (req, res) => {
  const id = Number(req.params.id);
  const person = db.prepare("SELECT * FROM people WHERE id = ?").get(id);
  if (!person) return res.status(404).json({ error: "ไม่พบรายชื่อ" });
  const full_name = clean(req.body.full_name, 150);
  if (!full_name) return res.status(400).json({ error: "กรุณากรอกชื่อ-นามสกุล" });
  const photo = req.file ? `/uploads/${req.file.filename}` : person.photo;
  db.prepare(`UPDATE people SET full_name=?, phone=?, category=?, details=?, photo=? WHERE id=?`)
    .run(full_name, clean(req.body.phone, 50), clean(req.body.category, 100), clean(req.body.details, 1000), photo, id);
  res.json({ ok: true });
});
app.post("/api/people/import", requireAdmin, (req, res) => {
  const rows = Array.isArray(req.body.people) ? req.body.people.slice(0, 1000) : [];
  if (!rows.length) return res.status(400).json({ error: "ไม่พบข้อมูลสำหรับนำเข้า" });
  const insert = db.prepare(`INSERT INTO people (full_name, phone, category, details) VALUES (?, ?, ?, ?)`);
  const importRows = db.transaction(items => {
    let imported = 0;
    for (const item of items) {
      const name = clean(item.full_name, 150);
      if (!name) continue;
      insert.run(name, clean(item.phone, 50), clean(item.category, 100), clean(item.details, 1000));
      imported++;
    }
    return imported;
  });
  const imported = importRows(rows);
  res.json({ ok: true, imported });
});

app.delete("/api/people/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const person = db.prepare("SELECT photo FROM people WHERE id = ?").get(id);
  if (!person) return res.status(404).json({ error: "ไม่พบรายชื่อ" });
  db.prepare("DELETE FROM people WHERE id = ?").run(id);
  if (person.photo) {
    const p = path.join(ROOT, "public", person.photo.replace(/^\//, ""));
    if (p.startsWith(uploadDir) && fs.existsSync(p)) fs.unlinkSync(p);
  }
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Online Directory running at http://localhost:${PORT}`));
