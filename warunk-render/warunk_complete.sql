-- ============================================================
-- warunk_complete.sql
-- Database lengkap untuk Warunk POS
-- Jalankan di MySQL Railway/Render/Lokal
-- ============================================================

CREATE DATABASE IF NOT EXISTS warunk CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE warunk;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS detail_penjualan;
DROP TABLE IF EXISTS mutasi_stock;
DROP TABLE IF EXISTS penjualan;
DROP TABLE IF EXISTS product;
DROP TABLE IF EXISTS kategori;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ── Tabel users ──
CREATE TABLE users (
  id         INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  username   VARCHAR(50)    NOT NULL UNIQUE,
  password   VARCHAR(100)   NOT NULL,
  nama       VARCHAR(100)   NOT NULL,
  role       ENUM('admin','kasir') NOT NULL DEFAULT 'kasir',
  created_at DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Tabel kategori ──
CREATE TABLE kategori (
  id    INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  kode  VARCHAR(10)   NOT NULL UNIQUE,
  nama  VARCHAR(50)   NOT NULL,
  emoji VARCHAR(10)   DEFAULT '🍱',
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Tabel product ──
CREATE TABLE product (
  kd_brg    CHAR(6)        NOT NULL,
  nama_brg  VARCHAR(50)    NOT NULL,
  jenis     VARCHAR(20)    NOT NULL,
  harga     DECIMAL(15,2)  NOT NULL DEFAULT 0,
  stok      INT UNSIGNED   NOT NULL DEFAULT 0,
  stok_min  INT UNSIGNED   NOT NULL DEFAULT 5,
  aktif     TINYINT(1)     NOT NULL DEFAULT 1,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (kd_brg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Tabel penjualan (transaksi header) ──
CREATE TABLE penjualan (
  id_jual       INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  no_order      VARCHAR(30)    NOT NULL,
  tgl_penjualan DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  kasir_id      INT UNSIGNED   NULL,
  kasir_nama    VARCHAR(100)   NOT NULL DEFAULT '',
  total         DECIMAL(20,2)  NOT NULL DEFAULT 0,
  diskon        DECIMAL(20,2)  NOT NULL DEFAULT 0,
  total_bayar   DECIMAL(20,2)  NOT NULL DEFAULT 0,
  metode        VARCHAR(20)    NOT NULL DEFAULT 'Tunai',
  bayar         DECIMAL(20,2)  NOT NULL DEFAULT 0,
  kembalian     DECIMAL(20,2)  NOT NULL DEFAULT 0,
  status        ENUM('lunas','batal','pending') NOT NULL DEFAULT 'lunas',
  catatan       VARCHAR(200)   DEFAULT NULL,
  PRIMARY KEY (id_jual),
  UNIQUE KEY uq_no_order (no_order),
  KEY idx_tgl (tgl_penjualan),
  KEY idx_kasir (kasir_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Tabel detail_penjualan (transaksi detail) ──
CREATE TABLE detail_penjualan (
  id_detail   CHAR(10)       NOT NULL,
  id_jual     INT UNSIGNED   NOT NULL,
  kd_brg      CHAR(6)        NOT NULL,
  nama_brg    VARCHAR(50)    NOT NULL,
  qty         INT UNSIGNED   NOT NULL,
  harga       DECIMAL(20,2)  NOT NULL,
  diskon_item DECIMAL(20,2)  NOT NULL DEFAULT 0,
  subtotal    DECIMAL(20,2)  NOT NULL,
  PRIMARY KEY (id_detail),
  KEY fk_detail_jual (id_jual),
  KEY fk_detail_produk (kd_brg),
  CONSTRAINT fk_detail_jual   FOREIGN KEY (id_jual) REFERENCES penjualan (id_jual) ON DELETE CASCADE,
  CONSTRAINT fk_detail_produk FOREIGN KEY (kd_brg)  REFERENCES product (kd_brg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Tabel mutasi_stock ──
CREATE TABLE mutasi_stock (
  id_mutasi   CHAR(10)       NOT NULL,
  kd_brg      CHAR(6)        NOT NULL,
  tgl_mutasi  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  jns_mutasi  ENUM('masuk','keluar','penyesuaian') NOT NULL,
  qty         INT            NOT NULL,
  stok_before INT            NOT NULL DEFAULT 0,
  stok_after  INT            NOT NULL DEFAULT 0,
  ref_id      VARCHAR(30)    DEFAULT NULL,
  keterangan  VARCHAR(200)   DEFAULT NULL,
  user_nama   VARCHAR(100)   DEFAULT NULL,
  PRIMARY KEY (id_mutasi),
  KEY fk_mutasi_produk (kd_brg),
  KEY idx_mutasi_tgl (tgl_mutasi),
  CONSTRAINT fk_mutasi_produk FOREIGN KEY (kd_brg) REFERENCES product (kd_brg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- DATA AWAL
-- ============================================================

INSERT INTO users (username, password, nama, role) VALUES
('admin',  'admin123',  'Administrator', 'admin'),
('kasir1', 'kasir123',  'Kasir 1',       'kasir'),
('kasir2', 'kasir456',  'Kasir 2',       'kasir');

INSERT INTO kategori (kode, nama, emoji) VALUES
('mieayam', 'Mie Ayam', '🍜'),
('bakso',   'Bakso',    '🥣'),
('pangsit', 'Pangsit',  '🥟'),
('dimsum',  'Dimsum',   '🫕');

INSERT INTO product (kd_brg, nama_brg, jenis, harga, stok, stok_min) VALUES
('BK0001', 'Bakso Urat',       'bakso',   15000, 30, 5),
('BK0002', 'Bakso Telur',      'bakso',   18000, 22, 5),
('BK0003', 'Bakso Jumbo',      'bakso',   22000, 10, 3),
('BK0004', 'Bakso Beranak',    'bakso',   30000,  8, 3),
('DM0001', 'Dimsum Ayam',      'dimsum',  15000, 24, 5),
('DM0002', 'Dimsum Udang',     'dimsum',  18000, 20, 5),
('DM0003', 'Dimsum Keju',      'dimsum',  17000, 17, 5),
('DM0004', 'Dimsum Mix 6 pcs', 'dimsum',  28000,  9, 3),
('MA0001', 'Mie Ayam Original','mieayam', 12000, 24, 5),
('MA0002', 'Mie Ayam Bakso',   'mieayam', 15000, 20, 5),
('MA0003', 'Mie Ayam Ceker',   'mieayam', 17000, 15, 5),
('MA0004', 'Mie Ayam Pangsit', 'mieayam', 16000, 18, 5),
('PG0001', 'Pangsit Rebus',    'pangsit', 10000, 16, 5),
('PG0002', 'Pangsit Goreng',   'pangsit', 12000, 14, 5),
('PG0003', 'Pangsit Kuah',     'pangsit', 13000, 12, 5);

-- Verifikasi
SELECT CONCAT('✅ users: ',    COUNT(*), ' rows') s FROM users    UNION ALL
SELECT CONCAT('✅ product: ',  COUNT(*), ' rows') s FROM product  UNION ALL
SELECT CONCAT('✅ kategori: ', COUNT(*), ' rows') s FROM kategori UNION ALL
SELECT CONCAT('✅ Semua tabel siap!') s;
