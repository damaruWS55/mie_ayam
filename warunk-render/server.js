const express = require('express');
const mysql   = require('mysql2/promise');
const session = require('express-session');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── DB Pool ──
const db = mysql.createPool({
  host:               process.env.DB_HOST     || '127.0.0.1',
  port:     parseInt(process.env.DB_PORT)     || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASS     || '',
  database:           process.env.DB_NAME     || 'warunk',
  waitForConnections: true,
  connectionLimit:    10,
  timezone:           '+07:00',
});

// ── Middleware ──
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret:            process.env.SESSION_SECRET || 'warunk-pos-secret-2024',
  resave:            false,
  saveUninitialized: false,
  cookie:            { maxAge: 24 * 60 * 60 * 1000, secure: false },
}));

// ── Auth middleware ──
function auth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ ok: false, data: 'Login required' });
  next();
}
function adminOnly(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin')
    return res.status(403).json({ ok: false, data: 'Admin only' });
  next();
}

// ── Helper: generate ID ──
async function nextId(table, field, prefix, pad) {
  const [rows] = await db.query(
    `SELECT MAX(CAST(SUBSTRING(${field}, ${prefix.length + 1}) AS UNSIGNED)) n FROM \`${table}\``
  );
  return prefix + String((rows[0].n || 0) + 1).padStart(pad, '0');
}

function makeOrderNo(id) {
  const d = new Date();
  const ymd = d.toISOString().slice(0,10).replace(/-/g,'');
  return `ORD-${ymd}-${String(id).padStart(4,'0')}`;
}

// ══════════════════════════════════════════
// AUTH ROUTES
// ══════════════════════════════════════════
app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const [[user]] = await db.query(
      'SELECT * FROM users WHERE username=? AND password=?', [username, password]
    );
    if (user) {
      req.session.user = { id: user.id, username: user.username, nama: user.nama, role: user.role };
      return res.redirect('/');
    }
    res.redirect('/login?error=1');
  } catch (e) {
    res.redirect('/login?error=1');
  }
});

app.get('/logout', (req, res) => { req.session.destroy(); res.redirect('/login'); });

app.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ══════════════════════════════════════════
// API — SESSION
// ══════════════════════════════════════════
app.get('/api/me', auth, (req, res) => res.json({ ok: true, data: req.session.user }));

// ══════════════════════════════════════════
// API — PRODUCTS
// ══════════════════════════════════════════
app.get('/api/products', auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM product WHERE aktif=1 ORDER BY jenis, nama_brg'
    );
    res.json({ ok: true, data: rows });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

// ══════════════════════════════════════════
// API — KATEGORI
// ══════════════════════════════════════════
app.get('/api/kategori', auth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM kategori ORDER BY nama');
    res.json({ ok: true, data: rows });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

// ══════════════════════════════════════════
// API — TRANSAKSI / PENJUALAN
// ══════════════════════════════════════════
app.get('/api/penjualan', auth, async (req, res) => {
  try {
    const limit  = parseInt(req.query.limit)  || 50;
    const offset = parseInt(req.query.offset) || 0;
    const tgl    = req.query.tgl || '';
    let sql = 'SELECT * FROM penjualan';
    const params = [];
    if (tgl) { sql += ' WHERE DATE(tgl_penjualan)=?'; params.push(tgl); }
    sql += ' ORDER BY id_jual DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const [rows] = await db.query(sql, params);
    const [[{ total }]] = await db.query('SELECT COUNT(*) total FROM penjualan' + (tgl ? ' WHERE DATE(tgl_penjualan)=?' : ''), tgl ? [tgl] : []);
    res.json({ ok: true, data: rows, total });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

app.get('/api/penjualan/:id', auth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [[jual]] = await db.query('SELECT * FROM penjualan WHERE id_jual=?', [id]);
    const [det]    = await db.query(
      'SELECT * FROM detail_penjualan WHERE id_jual=? ORDER BY id_detail', [id]
    );
    if (!jual) return res.json({ ok: false, data: 'Transaksi tidak ditemukan' });
    res.json({ ok: true, data: { penjualan: jual, detail: det } });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

// ── POST checkout ──
app.post('/api/checkout', auth, async (req, res) => {
  const { items, metode, bayar, diskon = 0, catatan = '' } = req.body;
  if (!items || !items.length) return res.json({ ok: false, data: 'Keranjang kosong' });

  const total       = items.reduce((s, i) => s + Number(i.subtotal), 0);
  const total_bayar = total - Number(diskon);
  const kembalian   = metode === 'Tunai' ? Number(bayar) - total_bayar : 0;
  const kasir       = req.session.user;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Validasi stok dulu
    for (const item of items) {
      const [[p]] = await conn.query('SELECT stok FROM product WHERE kd_brg=? FOR UPDATE', [item.kd_brg]);
      if (!p || p.stok < item.qty)
        throw new Error(`Stok ${item.kd_brg} tidak cukup`);
    }

    // Insert penjualan (no_order sementara, update setelah dapat ID)
    const [result] = await conn.query(
      `INSERT INTO penjualan (no_order,tgl_penjualan,kasir_id,kasir_nama,total,diskon,total_bayar,metode,bayar,kembalian,status,catatan)
       VALUES ('TEMP',NOW(),?,?,?,?,?,?,?,?,'lunas',?)`,
      [kasir.id, kasir.nama, total, diskon, total_bayar, metode, bayar, kembalian, catatan]
    );
    const id_jual  = result.insertId;
    const no_order = makeOrderNo(id_jual);
    await conn.query('UPDATE penjualan SET no_order=? WHERE id_jual=?', [no_order, id_jual]);

    // Insert detail + update stok + mutasi
    for (const item of items) {
      const id_detail = await nextId('detail_penjualan', 'id_detail', 'DT', 8);
      await conn.query(
        'INSERT INTO detail_penjualan VALUES (?,?,?,?,?,?,?)',
        [id_detail, id_jual, item.kd_brg, item.nama_brg || item.kd_brg, item.qty, item.harga, item.subtotal]
      );

      const [[p]] = await conn.query('SELECT stok FROM product WHERE kd_brg=?', [item.kd_brg]);
      const stok_before = p.stok;
      const stok_after  = stok_before - item.qty;
      await conn.query('UPDATE product SET stok=? WHERE kd_brg=?', [stok_after, item.kd_brg]);

      const id_mutasi = await nextId('mutasi_stock', 'id_mutasi', 'MT', 8);
      await conn.query(
        `INSERT INTO mutasi_stock VALUES (?,?,NOW(),'keluar',?,?,?,?,?,?)`,
        [id_mutasi, item.kd_brg, item.qty, stok_before, stok_after, no_order, `Penjualan ${no_order}`, kasir.nama]
      );
    }

    await conn.commit();
    res.json({ ok: true, data: { id_jual, no_order, total, total_bayar, kembalian, diskon } });
  } catch (e) {
    await conn.rollback();
    res.json({ ok: false, data: e.message });
  } finally {
    conn.release();
  }
});

// ── DELETE / batal transaksi (admin only) ──
app.delete('/api/penjualan/:id', auth, adminOnly, async (req, res) => {
  const id = parseInt(req.params.id);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[jual]] = await conn.query('SELECT * FROM penjualan WHERE id_jual=?', [id]);
    if (!jual) throw new Error('Transaksi tidak ditemukan');

    const [det] = await conn.query('SELECT * FROM detail_penjualan WHERE id_jual=?', [id]);
    for (const d of det) {
      const [[p]] = await conn.query('SELECT stok FROM product WHERE kd_brg=?', [d.kd_brg]);
      const stok_before = p.stok;
      const stok_after  = stok_before + d.qty;
      await conn.query('UPDATE product SET stok=? WHERE kd_brg=?', [stok_after, d.kd_brg]);
      const id_mutasi = await nextId('mutasi_stock', 'id_mutasi', 'MT', 8);
      await conn.query(
        `INSERT INTO mutasi_stock VALUES (?,?,NOW(),'masuk',?,?,?,?,?,?)`,
        [id_mutasi, d.kd_brg, d.qty, stok_before, stok_after, jual.no_order, `Batal ${jual.no_order}`, req.session.user.nama]
      );
    }
    await conn.query('UPDATE penjualan SET status=? WHERE id_jual=?', ['batal', id]);
    await conn.commit();
    res.json({ ok: true, data: 'Transaksi dibatalkan' });
  } catch (e) {
    await conn.rollback();
    res.json({ ok: false, data: e.message });
  } finally {
    conn.release();
  }
});

// ══════════════════════════════════════════
// API — MUTASI STOK
// ══════════════════════════════════════════
app.get('/api/mutasi', auth, async (req, res) => {
  try {
    const jns = req.query.jns || '';
    let sql = `SELECT m.*, p.nama_brg FROM mutasi_stock m
               JOIN product p USING(kd_brg)`;
    const params = [];
    if (jns) { sql += ' WHERE m.jns_mutasi=?'; params.push(jns); }
    sql += ' ORDER BY tgl_mutasi DESC LIMIT 100';
    const [rows] = await db.query(sql, params);
    res.json({ ok: true, data: rows });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

app.post('/api/mutasi_manual', auth, adminOnly, async (req, res) => {
  const { kd_brg, jns_mutasi, qty, keterangan } = req.body;
  if (!kd_brg || !qty) return res.json({ ok: false, data: 'Data tidak valid' });

  try {
    const [[p]] = await db.query('SELECT stok FROM product WHERE kd_brg=?', [kd_brg]);
    if (!p) return res.json({ ok: false, data: 'Produk tidak ditemukan' });

    const stok_before = p.stok;
    let stok_after;
    if (jns_mutasi === 'masuk')        stok_after = stok_before + parseInt(qty);
    else if (jns_mutasi === 'keluar')  stok_after = stok_before - parseInt(qty);
    else                               stok_after = parseInt(qty);

    await db.query('UPDATE product SET stok=? WHERE kd_brg=?', [stok_after, kd_brg]);
    const id_mutasi = await nextId('mutasi_stock', 'id_mutasi', 'MT', 8);
    await db.query(
      'INSERT INTO mutasi_stock VALUES (?,?,NOW(),?,?,?,?,?,?,?)',
      [id_mutasi, kd_brg, jns_mutasi, qty, stok_before, stok_after, null, keterangan || 'Manual', req.session.user.nama]
    );
    res.json({ ok: true, data: { stok_baru: stok_after, id_mutasi } });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

// ══════════════════════════════════════════
// API — DASHBOARD STATS
// ══════════════════════════════════════════
app.get('/api/stats', auth, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0,10);
    const [[{ todayRev }]]  = await db.query(
      "SELECT COALESCE(SUM(total_bayar),0) todayRev FROM penjualan WHERE DATE(tgl_penjualan)=? AND status='lunas'", [today]
    );
    const [[{ totalRev }]]  = await db.query(
      "SELECT COALESCE(SUM(total_bayar),0) totalRev FROM penjualan WHERE status='lunas'"
    );
    const [[{ totalTrx }]]  = await db.query(
      "SELECT COUNT(*) totalTrx FROM penjualan WHERE status='lunas'"
    );
    const [[{ todayTrx }]]  = await db.query(
      "SELECT COUNT(*) todayTrx FROM penjualan WHERE DATE(tgl_penjualan)=? AND status='lunas'", [today]
    );
    const [[{ lowStok }]]   = await db.query(
      'SELECT COUNT(*) lowStok FROM product WHERE stok<=stok_min AND aktif=1'
    );
    const [topProd] = await db.query(
      `SELECT d.nama_brg, SUM(d.qty) total, SUM(d.subtotal) revenue
       FROM detail_penjualan d
       JOIN penjualan p USING(id_jual)
       WHERE p.status='lunas'
       GROUP BY d.kd_brg, d.nama_brg
       ORDER BY total DESC LIMIT 6`
    );
    const [lastTrx] = await db.query(
      "SELECT * FROM penjualan ORDER BY id_jual DESC LIMIT 5"
    );
    const [revenuePerDay] = await db.query(
      `SELECT DATE(tgl_penjualan) tgl, SUM(total_bayar) rev, COUNT(*) trx
       FROM penjualan WHERE status='lunas' AND tgl_penjualan >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY DATE(tgl_penjualan) ORDER BY tgl`
    );
    res.json({ ok: true, data: { todayRev, totalRev, totalTrx, todayTrx, lowStok, topProd, lastTrx, revenuePerDay } });
  } catch (e) { res.json({ ok: false, data: e.message }); }
});

// ══════════════════════════════════════════
// HEALTH CHECK (wajib untuk Render)
// ══════════════════════════════════════════
app.get('/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, status: 'healthy', db: 'connected' });
  } catch (e) {
    res.status(500).json({ ok: false, status: 'unhealthy', db: e.message });
  }
});

// ── Start ──
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🍜 Warunk POS v2 running on port ${PORT}`);
});
