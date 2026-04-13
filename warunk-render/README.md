# 🍜 Warunk POS v2 — Deploy ke Render

---

## 📁 Struktur File

```
warunk-pos/
├── server.js              ← Backend Node.js (Express + MySQL)
├── package.json           ← Dependencies
├── render.yaml            ← Konfigurasi Render (opsional)
├── warunk_complete.sql    ← Database lengkap (import sekali)
├── .gitignore
└── public/
    ├── index.html         ← Halaman utama POS
    ├── login.html         ← Halaman login
    ├── app.js             ← JavaScript frontend
    └── style.css          ← CSS styling
```

---

## 🗄️ Database — Tabel Lengkap

| Tabel | Fungsi |
|---|---|
| `users` | Data akun login kasir/admin |
| `kategori` | Kategori produk (mieayam, bakso, dll) |
| `product` | Data produk + stok + stok minimum |
| `penjualan` | Header transaksi (no_order, kasir, diskon, status) |
| `detail_penjualan` | Item per transaksi |
| `mutasi_stock` | Log semua perubahan stok (stok_before, stok_after) |

---

## 🚀 LANGKAH DEPLOY

### ═══ BAGIAN 1: SIAPKAN DATABASE MYSQL ═══

Kamu butuh MySQL hosting. Pilihan gratis:

**Opsi A — Aiven (recommended, gratis 1 bulan trial)**
1. Daftar di https://aiven.io
2. Buat service MySQL
3. Copy connection details (host, port, user, password, database)

**Opsi B — Pakai MySQL-mGft di Railway yang sudah ada**
1. Buka Railway → MySQL-mGft → tab Variables
2. Catat nilai: MYSQLHOST, MYSQLPORT, MYSQLUSER, MYSQLPASSWORD, MYSQLDATABASE

---

### ═══ BAGIAN 2: IMPORT DATABASE ═══

**Cara 1 — Via Railway CLI (kalau pakai Railway MySQL)**
```bash
railway connect MySQL-mGft
```
Lalu di MySQL prompt:
```sql
source C:/path/ke/warunk_complete.sql
```

**Cara 2 — Via TablePlus / DBeaver (GUI)**
1. Connect ke database MySQL
2. Buka menu File → Import → SQL File
3. Pilih file `warunk_complete.sql`
4. Run

**Cara 3 — Via Railway tab Database**
1. Buka Railway → MySQL-mGft → tab Database
2. Copy isi `warunk_complete.sql`
3. Paste di query editor → Run

---

### ═══ BAGIAN 3: PUSH KE GITHUB ═══

**Kalau repo sudah ada (lanjut dari sebelumnya):**
```bash
cd "D:\laragon\www\warung bakso"

# Hapus file PHP lama
del index.php api.php config.php login.php logout.php

# Copy semua file baru dari ZIP ke folder ini
# (server.js, package.json, render.yaml, .gitignore, folder public/)

git add .
git commit -m "v2: Node.js + database lengkap"
git push
```

**Kalau repo baru:**
```bash
cd "D:\laragon\www\warung bakso"
git init
git add .
git commit -m "v2: Warunk POS Node.js"
git remote add origin https://github.com/USERNAME/warunk-pos.git
git branch -M main
git push -u origin main
```

---

### ═══ BAGIAN 4: DEPLOY KE RENDER ═══

1. Buka https://render.com → Sign up / Login (bisa pakai GitHub)

2. Klik **"New +"** → pilih **"Web Service"**

3. Klik **"Connect a repository"** → pilih repo `warunk-pos` kamu

4. Isi form:
   - **Name**: `warunk-pos` (atau bebas)
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: `Free`

5. Scroll ke bawah → bagian **Environment Variables** → tambahkan:

   | Key | Value |
   |---|---|
   | `DB_HOST` | host MySQL kamu |
   | `DB_PORT` | `3306` |
   | `DB_USER` | user MySQL kamu |
   | `DB_PASS` | password MySQL kamu |
   | `DB_NAME` | `warunk` |
   | `SESSION_SECRET` | isi bebas misal `warunk2024secret` |

6. Klik **"Create Web Service"**

7. Tunggu build selesai (~3-5 menit) → status jadi **Live** ✅

---

### ═══ BAGIAN 5: CEK HASIL ═══

**Cek health database:**
```
https://nama-app.onrender.com/health
```
Harus muncul:
```json
{"ok":true,"status":"healthy","db":"connected"}
```

**Cek API produk:**
```
https://nama-app.onrender.com/api/products
```
> Akan redirect ke login dulu — itu normal!

**Buka aplikasi:**
```
https://nama-app.onrender.com
```

Login dengan:
- `admin` / `admin123`
- `kasir1` / `kasir123`

---

## ⚠️ CATATAN PENTING RENDER FREE TIER

- App akan **sleep** setelah 15 menit tidak ada request
- Request pertama setelah sleep butuh ~30 detik (cold start)
- Untuk menghindari ini, bisa pakai https://uptimerobot.com untuk ping app setiap 10 menit (gratis)

---

## 🔌 API ENDPOINTS

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/health` | Cek status server + DB |
| GET | `/api/me` | Info user yang login |
| GET | `/api/products` | Semua produk aktif |
| GET | `/api/kategori` | Semua kategori |
| GET | `/api/penjualan` | Riwayat transaksi |
| GET | `/api/penjualan/:id` | Detail transaksi |
| POST | `/api/checkout` | Proses transaksi baru |
| DELETE | `/api/penjualan/:id` | Batal transaksi (admin) |
| GET | `/api/mutasi` | Riwayat mutasi stok |
| POST | `/api/mutasi_manual` | Restock/penyesuaian (admin) |
| GET | `/api/stats` | Data dashboard |

---

## 🆘 Troubleshooting

**Error: "Can't connect to MySQL"**
→ Cek nilai DB_HOST, DB_USER, DB_PASS, DB_NAME di Environment Variables Render

**Error: "Table doesn't exist"**
→ Belum import `warunk_complete.sql` ke database

**App tidak bisa dibuka / 502 error**
→ Cek build log di Render Dashboard → tab Logs

**Produk tidak muncul tapi tidak ada error**
→ Buka `/health` untuk cek koneksi DB
→ Buka `/api/products` langsung di browser
