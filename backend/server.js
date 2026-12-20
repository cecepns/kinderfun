const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const multer = require('multer');

// Ensure upload directory exists
const uploadDir = path.join(__dirname, 'uploads-kinderfun');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = `${Date.now()}-${Math.round(Math.random() * 1E9)}${ext}`;
    cb(null, filename);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Generic upload endpoint
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Tidak ada file yang diunggah' });
  }
  const fileUrl = `/uploads/${req.file.filename}`;
  return res.json({ success: true, url: fileUrl, message: 'Upload berhasil' });
});


// Database connection pool
let dbPool = null;
let dbInitError = null;

try {
  dbPool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'kinderfun_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true // Prevents MySQL DATE types from serializing into UTC ISO timestamps
  });
} catch (err) {
  dbInitError = err;
  console.error('❌ MySQL Pool initialization error:', err.message);
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatLocalDate(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isValidDateStr(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str.trim());
}

// Resolve flexible historical time filters (daily date, weekly, monthly month+year, yearly, custom range, or all)
function resolveDateRange(query = {}, defaultPeriod = null) {
  const rawPeriod = query.period || defaultPeriod;
  const rawDate = typeof query.date === 'string' ? query.date.trim() : '';
  const rawStart = typeof query.start_date === 'string' ? query.start_date.trim() : '';
  const rawEnd = typeof query.end_date === 'string' ? query.end_date.trim() : '';
  const rawYear = query.year !== undefined ? parseInt(query.year, 10) : NaN;
  const rawMonthStr = query.month !== undefined ? String(query.month).trim().toLowerCase() : '';
  const rawMonth = parseInt(rawMonthStr, 10);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const hasExplicitFilter = Boolean(
    query.period || query.date || query.month || query.year || query.start_date || query.end_date
  );

  if (!hasExplicitFilter && !defaultPeriod) {
    return { hasFilter: false, period: null, startDate: null, endDate: null };
  }

  if (rawPeriod === 'all') {
    return { hasFilter: false, period: 'all', startDate: null, endDate: null };
  }

  if (rawPeriod === 'range' || (isValidDateStr(rawStart) && isValidDateStr(rawEnd))) {
    const today = formatLocalDate(now);
    let startDate = isValidDateStr(rawStart) ? rawStart : (isValidDateStr(rawEnd) ? rawEnd : today);
    let endDate = isValidDateStr(rawEnd) ? rawEnd : startDate;
    if (startDate > endDate) {
      [startDate, endDate] = [endDate, startDate];
    }
    return { hasFilter: true, period: 'range', startDate, endDate };
  }

  if (rawPeriod === 'daily' || (!query.period && isValidDateStr(rawDate))) {
    const targetDate = isValidDateStr(rawDate) ? rawDate : formatLocalDate(now);
    return { hasFilter: true, period: 'daily', startDate: targetDate, endDate: targetDate };
  }

  if (rawPeriod === 'weekly') {
    const endDate = formatLocalDate(now);
    const startObj = new Date(now);
    startObj.setDate(startObj.getDate() - 6);
    const startDate = formatLocalDate(startObj);
    return { hasFilter: true, period: 'weekly', startDate, endDate };
  }

  if (rawPeriod === 'yearly' || (rawPeriod === 'monthly' && (rawMonthStr === 'all' || rawMonthStr === '0'))) {
    const y = !Number.isNaN(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : currentYear;
    return { hasFilter: true, period: 'yearly', startDate: `${y}-01-01`, endDate: `${y}-12-31`, year: y };
  }

  if (rawPeriod === 'monthly' || query.month !== undefined || query.year !== undefined) {
    const y = !Number.isNaN(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : currentYear;
    const m = !Number.isNaN(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : currentMonth;
    const mm = String(m).padStart(2, '0');
    const lastDay = String(new Date(y, m, 0).getDate()).padStart(2, '0');
    return {
      hasFilter: true,
      period: 'monthly',
      startDate: `${y}-${mm}-01`,
      endDate: `${y}-${mm}-${lastDay}`,
      year: y,
      month: m
    };
  }

  return { hasFilter: false, period: null, startDate: null, endDate: null };
}

// Helper pagination parser
function getPaginationParams(req) {
  const isExport = req.query.export === 'true' || req.query.export === '1';
  const page = isExport ? 1 : Math.max(1, parseInt(req.query.page) || 1);
  const limit = isExport ? 100000 : Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const offset = (page - 1) * limit;
  const search = req.query.search ? req.query.search.trim().toLowerCase() : '';
  return { page, limit, offset, search, isExport };
}

function getErrorMessage(err, defaultMsg = 'Terjadi kesalahan pada database') {
  if (!err) return defaultMsg;
  if (err.message) return err.message;
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    const details = err.errors.map(e => e.message || e.code).filter(Boolean).join('; ');
    if (details) return details;
  }
  return err.code || defaultMsg;
}

// Check MySQL connection on startup
async function initDb() {
  if (!dbPool) {
    console.error('❌ MySQL database pool unavailable:', getErrorMessage(dbInitError, 'Initialization failed'));
    return;
  }

  try {
    const conn = await dbPool.getConnection();
    console.log('✅ Connected to MySQL database successfully!');
    conn.release();

    // Auto run migration to add status column in point_redemptions & activities/settings table if not exists
    try {
      const [columns] = await dbPool.query("SHOW COLUMNS FROM point_redemptions LIKE 'status'");
      if (columns.length === 0) {
        await dbPool.query("ALTER TABLE point_redemptions ADD COLUMN status ENUM('pending', 'picked_up') DEFAULT 'picked_up'");
        console.log('✅ Added status column to point_redemptions table.');
      }

      await dbPool.query(`
        CREATE TABLE IF NOT EXISTS activities (
          id INT AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          category VARCHAR(100) DEFAULT 'Kegiatan',
          cover_image VARCHAR(255),
          description LONGTEXT,
          author VARCHAR(100) DEFAULT 'Admin Kinderfun',
          event_date DATE NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await dbPool.query(`
        CREATE TABLE IF NOT EXISTS settings (
          setting_key VARCHAR(100) PRIMARY KEY,
          setting_value TEXT NOT NULL,
          description VARCHAR(255),
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await dbPool.query(`
        INSERT INTO settings (setting_key, setting_value, description)
        VALUES ('default_visit_points', '10', 'Default poin reward per transaksi kunjungan')
        ON DUPLICATE KEY UPDATE setting_key = setting_key;
      `);

      await dbPool.query(`
        INSERT INTO settings (setting_key, setting_value, description)
        VALUES ('yatim_weekly_quota', '10', 'Kuota maksimal program Yatim Happy Day setiap hari Kamis')
        ON DUPLICATE KEY UPDATE setting_key = setting_key;
      `);

      // Add points_reward column to packages for per-package point classification
      try {
        const [pkgCols] = await dbPool.query("SHOW COLUMNS FROM packages LIKE 'points_reward'");
        if (pkgCols.length === 0) {
          await dbPool.query("ALTER TABLE packages ADD COLUMN points_reward INT NOT NULL DEFAULT 10 AFTER best_value");
          console.log('✅ Added points_reward column to packages table.');
        }
      } catch (pkgMigErr) {
        console.error('⚠️ Packages table migration error:', getErrorMessage(pkgMigErr));
      }

      // Add-on items table (Kaos Kaki, Minuman, Snack, dll)
      await dbPool.query(`
        CREATE TABLE IF NOT EXISTS addon_items (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(150) NOT NULL,
          category VARCHAR(100) DEFAULT 'Barang',
          price DECIMAL(12,2) NOT NULL DEFAULT 0,
          is_active TINYINT(1) DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      const [addonCountRows] = await dbPool.query("SELECT COUNT(*) as total FROM addon_items");
      if (addonCountRows[0].total === 0) {
        await dbPool.query(`
          INSERT INTO addon_items (name, category, price, is_active) VALUES
          ('Kaos Kaki Anak', 'Kaos Kaki', 10000, 1),
          ('Kaos Kaki Dewasa/Pendamping', 'Kaos Kaki', 10000, 1),
          ('Air Mineral 330ml', 'Minuman', 5000, 1),
          ('Susu UHT / Minuman', 'Minuman', 8000, 1),
          ('Snack / Biskuit', 'Snack', 10000, 1)
        `);
        console.log('✅ Seeded default addon_items table.');
      }

      // Yatim Happy Day program table (free Thursday play program, no payment & no points)
      await dbPool.query(`
        CREATE TABLE IF NOT EXISTS yatim_happy_day (
          id INT AUTO_INCREMENT PRIMARY KEY,
          voucher_code VARCHAR(50) NOT NULL UNIQUE,
          nik VARCHAR(20) NULL,
          child_name VARCHAR(100) NOT NULL,
          age INT NOT NULL,
          companion_phone VARCHAR(30) NOT NULL,
          address TEXT NOT NULL,
          play_date DATE NOT NULL,
          status ENUM('registered', 'played') DEFAULT 'played',
          notes TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        const [yatimCols] = await dbPool.query("SHOW COLUMNS FROM yatim_happy_day LIKE 'nik'");
        if (yatimCols.length === 0) {
          await dbPool.query("ALTER TABLE yatim_happy_day ADD COLUMN nik VARCHAR(20) NULL AFTER voucher_code");
          console.log('✅ Added nik column to yatim_happy_day table.');
        }
      } catch (yatimMigErr) {
        console.error('⚠️ Yatim Happy Day table migration error:', getErrorMessage(yatimMigErr));
      }

      // Check and migrate transactions table for multi-children and items support
      try {
        const [trxCols] = await dbPool.query("SHOW COLUMNS FROM transactions LIKE 'visitors_count'");
        if (trxCols.length === 0) {
          await dbPool.query("ALTER TABLE transactions ADD COLUMN visitors_count INT DEFAULT 1 AFTER package_name");
          console.log('✅ Added visitors_count column to transactions table.');
        }
        const [detailCols] = await dbPool.query("SHOW COLUMNS FROM transactions LIKE 'items_detail'");
        if (detailCols.length === 0) {
          await dbPool.query("ALTER TABLE transactions ADD COLUMN items_detail LONGTEXT NULL AFTER notes");
          console.log('✅ Added items_detail column to transactions table.');
        }
        await dbPool.query("ALTER TABLE transactions MODIFY COLUMN package_id INT NULL");
        await dbPool.query("ALTER TABLE transactions MODIFY COLUMN package_name VARCHAR(255) NOT NULL");
      } catch (trxMigErr) {
        console.error('⚠️ Transactions table migration error:', getErrorMessage(trxMigErr));
      }

      console.log('✅ Checked/created activities & settings table structure.');
    } catch (migErr) {
      console.error('⚠️ Migration error:', getErrorMessage(migErr));
    }
  } catch (err) {
    console.error('❌ MySQL connection failed:', getErrorMessage(err));
  }
}
initDb();

// --- ROUTES ---

// Fail immediately if MySQL pool failed to initialize at startup
app.use('/api', (req, res, next) => {
  if (req.path === '/upload') return next();
  if (!dbPool) {
    return res.status(500).json({
      success: false,
      message: getErrorMessage(dbInitError, 'Koneksi database MySQL tidak tersedia')
    });
  }
  next();
});

// Auth endpoints
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const [rows] = await dbPool.query('SELECT id, name, email, role, phone FROM users WHERE email = ? AND password = ?', [email, password]);
    if (rows.length > 0) {
      return res.json({
        success: true,
        data: { token: 'jwt-token-' + rows[0].id, user: rows[0] }
      });
    }
    return res.status(401).json({ success: false, message: 'Email atau password salah' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Users / Staff Management endpoints
app.get('/api/users', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);

  try {
    let sql = 'SELECT id, name, email, role, phone, created_at FROM users';
    let countSql = 'SELECT COUNT(*) as total FROM users';
    const params = [];

    if (search) {
      sql += ' WHERE name LIKE ? OR email LIKE ?';
      countSql += ' WHERE name LIKE ? OR email LIKE ?';
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern);
    }

    sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/users', async (req, res) => {
  const { name, email, password, role, phone } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: 'Nama, email, dan password wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO users (name, email, password, role, phone) VALUES (?, ?, ?, ?, ?)',
      [name, email, password, role || 'staff', phone || '']
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, name, email, role }, message: 'Pegawai berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/users/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, email, password, role, phone } = req.body;

  try {
    if (password) {
      await dbPool.query(
        'UPDATE users SET name = ?, email = ?, password = ?, role = ?, phone = ? WHERE id = ?',
        [name, email, password, role, phone, id]
      );
    } else {
      await dbPool.query(
        'UPDATE users SET name = ?, email = ?, role = ?, phone = ? WHERE id = ?',
        [name, email, role, phone, id]
      );
    }
    return res.json({ success: true, message: 'Data pegawai berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    await dbPool.query('DELETE FROM users WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Pegawai berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});


// Customers endpoints
app.get('/api/customers', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const sortMap = {
    points_balance: 'points_balance',
    parent_name: 'parent_name',
    created_at: 'created_at',
    id: 'id'
  };
  const sortColumn = sortMap[req.query.sort_by] || 'id';
  const sortOrder = String(req.query.sort_order || '').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const secondaryOrder = sortColumn === 'id' ? '' : ', id DESC';

  try {
    let sql = 'SELECT * FROM customers';
    let countSql = 'SELECT COUNT(*) as total FROM customers';
    const params = [];
    
    if (search) {
      sql += ' WHERE parent_name LIKE ? OR child_name LIKE ? OR phone LIKE ?';
      countSql += ' WHERE parent_name LIKE ? OR child_name LIKE ? OR phone LIKE ?';
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern, searchPattern);
    }
    
    sql += ` ORDER BY ${sortColumn} ${sortOrder}${secondaryOrder} LIMIT ? OFFSET ?`;
    
    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    return res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/customers', async (req, res) => {
  let { parent_name, child_name, child_names, phone, email, is_member } = req.body;
  if (!child_name && Array.isArray(child_names)) {
    child_name = child_names.filter(Boolean).map(c => String(c).trim()).join(', ');
  }
  if (!parent_name || !child_name || !phone) {
    return res.status(400).json({ success: false, message: 'Nama orang tua, nama anak, dan no telepon wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO customers (parent_name, child_name, phone, email, is_member) VALUES (?, ?, ?, ?, ?)',
      [parent_name, child_name, phone, email || '', is_member ? 1 : 0]
    );
    const newCust = { id: result.insertId, parent_name, child_name, phone, email, points_balance: 0, is_member };
    return res.status(201).json({ success: true, data: newCust, message: 'Pelanggan berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/customers/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  let { parent_name, child_name, child_names, phone, email, points_balance, is_member } = req.body;
  if (!child_name && Array.isArray(child_names)) {
    child_name = child_names.filter(Boolean).map(c => String(c).trim()).join(', ');
  }

  try {
    await dbPool.query(
      'UPDATE customers SET parent_name = ?, child_name = ?, phone = ?, email = ?, points_balance = ?, is_member = ? WHERE id = ?',
      [parent_name, child_name, phone, email, points_balance, is_member ? 1 : 0, id]
    );
    return res.json({ success: true, message: 'Data pelanggan berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    await dbPool.query('DELETE FROM customers WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Pelanggan berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Packages endpoints
app.get('/api/packages', async (req, res) => {
  try {
    const [rows] = await dbPool.query('SELECT * FROM packages ORDER BY id ASC');
    return res.json({ success: true, data: rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/packages/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, duration_hours, weekday_price, weekend_price, best_value, is_member_package, points_reward } = req.body;
  const parsedPoints = points_reward !== undefined && points_reward !== '' ? Math.max(0, parseInt(points_reward, 10) || 0) : 10;

  try {
    await dbPool.query(
      'UPDATE packages SET name = ?, duration_hours = ?, weekday_price = ?, weekend_price = ?, best_value = ?, is_member_package = ?, points_reward = ? WHERE id = ?',
      [name, duration_hours, weekday_price, weekend_price, best_value ? 1 : 0, is_member_package ? 1 : 0, parsedPoints, id]
    );
    return res.json({ success: true, message: 'Harga paket & poin berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/packages', async (req, res) => {
  const { name, duration_hours, weekday_price, weekend_price, best_value, is_member_package, points_reward } = req.body;
  if (!name || weekday_price === undefined || weekend_price === undefined) {
    return res.status(400).json({ success: false, message: 'Nama paket, harga weekday, dan harga weekend wajib diisi' });
  }
  const parsedPoints = points_reward !== undefined && points_reward !== '' ? Math.max(0, parseInt(points_reward, 10) || 0) : 10;

  try {
    const [result] = await dbPool.query(
      'INSERT INTO packages (name, duration_hours, weekday_price, weekend_price, best_value, is_member_package, points_reward) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, duration_hours || 1, weekday_price, weekend_price, best_value ? 1 : 0, is_member_package ? 1 : 0, parsedPoints]
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, name, points_reward: parsedPoints }, message: 'Paket bermain berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/packages/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    await dbPool.query('DELETE FROM packages WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Paket bermain berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Transactions & POS endpoints
app.get('/api/transactions', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const range = resolveDateRange(req.query, null);
  const paymentMethod = req.query.payment_method ? String(req.query.payment_method).trim().toLowerCase() : '';

  try {
    let baseWhere = [];
    const params = [];

    if (range.hasFilter) {
      baseWhere.push('t.created_at >= ? AND t.created_at <= ?');
      params.push(`${range.startDate} 00:00:00`, `${range.endDate} 23:59:59`);
    }
    if (paymentMethod) {
      baseWhere.push('t.payment_method = ?');
      params.push(paymentMethod);
    }
    if (search) {
      baseWhere.push('(t.trx_code LIKE ? OR c.parent_name LIKE ? OR c.child_name LIKE ? OR t.package_name LIKE ?)');
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern);
    }

    const whereClause = baseWhere.length > 0 ? ' WHERE ' + baseWhere.join(' AND ') : '';

    const countSql = `SELECT COUNT(*) as total FROM transactions t JOIN customers c ON t.customer_id = c.id${whereClause}`;
    const sql = `
      SELECT t.*, CONCAT(c.parent_name, ' (', c.child_name, ')') as customer_name
      FROM transactions t
      JOIN customers c ON t.customer_id = c.id
      ${whereClause}
      ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?
    `;

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);
    const parsedRows = rows.map(r => {
      let items = [];
      try {
        if (r.items_detail) items = JSON.parse(r.items_detail);
      } catch (e) {
        items = [];
      }
      return {
        ...r,
        visitors_count: r.visitors_count || 1,
        items_detail: items
      };
    });

    return res.json({ success: true, data: parsedRows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/transactions', async (req, res) => {
  const { 
    customer_id, 
    package_id, 
    items, 
    is_weekend, 
    payment_method, 
    points_earned, 
    notes 
  } = req.body;

  if (!customer_id) {
    return res.status(400).json({ success: false, message: 'Pelanggan wajib dipilih' });
  }

  const trxCode = 'TRX-' + new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);

  let finalItems = [];
  let calculatedAmount = 0;
  let finalVisitorsCount = 1;
  let summaryPackageName = '';
  let primaryPackageId = package_id || null;
  let containsMemberPackage = false;

  if (items && Array.isArray(items) && items.length > 0) {
    finalItems = items;
    const ticketItems = items.filter(i => i.type === 'ticket');
    const addonItems = items.filter(i => i.type === 'item');

    finalVisitorsCount = ticketItems.reduce((acc, curr) => acc + (parseInt(curr.qty) || 1), 0);
    if (finalVisitorsCount === 0 && ticketItems.length === 0) {
      finalVisitorsCount = 1;
    }

    calculatedAmount = items.reduce((acc, item) => {
      const price = parseFloat(item.price || item.subtotal || 0);
      const qty = parseInt(item.qty) || 1;
      return acc + (item.type === 'ticket' ? price * qty : (item.subtotal ? parseFloat(item.subtotal) : price * qty));
    }, 0);

    const ticketSummary = ticketItems.map(t => `${t.child_name || 'Anak'} (${t.package_name || 'Tiket'})`).join(', ');
    const addonSummary = addonItems.map(a => `${a.name} (x${a.qty || 1})`).join(', ');
    summaryPackageName = [ticketSummary, addonSummary].filter(Boolean).join(' + ');

    if (ticketItems.length > 0 && ticketItems[0].package_id) {
      primaryPackageId = ticketItems[0].package_id;
    }
  }

  try {
    // Calculate default points if not provided: per-package points_reward or default_visit_points
    let finalPoints = 10;
    if (points_earned !== undefined && points_earned !== null) {
      finalPoints = Math.max(0, parseInt(points_earned, 10) || 0);
    } else {
      let defaultPointsPerKid = 10;
      const [settingRows] = await dbPool.query(
        "SELECT setting_value FROM settings WHERE setting_key = 'default_visit_points' LIMIT 1"
      );
      if (settingRows.length > 0 && settingRows[0].setting_value !== undefined) {
        defaultPointsPerKid = parseInt(settingRows[0].setting_value, 10) || 10;
      }
      if (items && Array.isArray(items) && items.length > 0) {
        const ticketItems = items.filter(i => i.type === 'ticket');
        if (ticketItems.length > 0) {
          const pkgIds = [...new Set(ticketItems.map(t => parseInt(t.package_id, 10)).filter(Boolean))];
          const pkgPointsMap = new Map();
          if (pkgIds.length > 0) {
            const placeholders = pkgIds.map(() => '?').join(',');
            const [pkgPointRows] = await dbPool.query(
              `SELECT id, points_reward FROM packages WHERE id IN (${placeholders})`,
              pkgIds
            );
            pkgPointRows.forEach(p => {
              pkgPointsMap.set(Number(p.id), p.points_reward !== null && p.points_reward !== undefined ? Number(p.points_reward) : defaultPointsPerKid);
            });
          }
          finalPoints = ticketItems.reduce((sum, t) => {
            const qty = parseInt(t.qty, 10) || 1;
            const pts = t.points_reward !== undefined
              ? Number(t.points_reward)
              : (pkgPointsMap.get(parseInt(t.package_id, 10)) ?? defaultPointsPerKid);
            return sum + (pts * qty);
          }, 0);
        } else {
          finalPoints = defaultPointsPerKid * Math.max(1, finalVisitorsCount);
        }
      } else if (primaryPackageId) {
        const [pkgPointRows] = await dbPool.query('SELECT points_reward FROM packages WHERE id = ? LIMIT 1', [primaryPackageId]);
        const pkgPts = pkgPointRows.length > 0 && pkgPointRows[0].points_reward !== null
          ? Number(pkgPointRows[0].points_reward)
          : defaultPointsPerKid;
        finalPoints = pkgPts * Math.max(1, finalVisitorsCount);
      } else {
        finalPoints = defaultPointsPerKid * Math.max(1, finalVisitorsCount);
      }
    }

    let finalAmount = calculatedAmount;
    if (!items || items.length === 0) {
      const [pkgRows] = await dbPool.query('SELECT * FROM packages WHERE id = ?', [package_id]);
      if (pkgRows.length === 0) return res.status(404).json({ success: false, message: 'Paket bermain tidak ditemukan' });
      const pkg = pkgRows[0];
      finalAmount = is_weekend ? pkg.weekend_price : pkg.weekday_price;
      summaryPackageName = pkg.name;
      primaryPackageId = pkg.id;
      finalVisitorsCount = 1;
      const [custRows] = await dbPool.query('SELECT * FROM customers WHERE id = ?', [customer_id]);
      if (custRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Pelanggan tidak ditemukan' });
      }
      const cust = custRows[0];
      finalItems = [{
        type: 'ticket',
        child_name: cust.child_name || 'Anak',
        package_id: pkg.id,
        package_name: pkg.name,
        price: finalAmount,
        qty: 1
      }];
      if (pkg.is_member_package) containsMemberPackage = true;
    }

    const [trxResult] = await dbPool.query(
      `INSERT INTO transactions (trx_code, customer_id, package_id, package_name, visitors_count, amount, is_weekend, points_earned, payment_method, notes, items_detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trxCode,
        customer_id,
        primaryPackageId,
        (summaryPackageName || 'Tiket Bermain').substring(0, 255),
        finalVisitorsCount,
        finalAmount,
        is_weekend ? 1 : 0,
        finalPoints,
        payment_method || 'qris',
        notes || '',
        JSON.stringify(finalItems)
      ]
    );

    // Update Customer points & member status
    await dbPool.query(
      'UPDATE customers SET points_balance = points_balance + ?, is_member = CASE WHEN ? = 1 THEN 1 ELSE is_member END WHERE id = ?',
      [finalPoints, containsMemberPackage ? 1 : 0, customer_id]
    );

    return res.status(201).json({
      success: true,
      data: { 
        id: trxResult.insertId, 
        trx_code: trxCode, 
        amount: finalAmount, 
        visitors_count: finalVisitorsCount,
        points_earned: finalPoints,
        items_detail: finalItems
      },
      message: `Transaksi berhasil (${finalVisitorsCount} Pengunjung)! Pelanggan mendapatkan ${finalPoints} poin.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Souvenirs / Merchandise endpoints
app.get('/api/souvenirs', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);

  try {
    let sql = 'SELECT * FROM souvenirs';
    let countSql = 'SELECT COUNT(*) as total FROM souvenirs';
    const params = [];

    if (search) {
      sql += ' WHERE name LIKE ? OR description LIKE ?';
      countSql += ' WHERE name LIKE ? OR description LIKE ?';
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }

    sql += ' ORDER BY point_cost ASC LIMIT ? OFFSET ?';

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);
    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/souvenirs', async (req, res) => {
  const { name, point_cost, stock, description, image_url } = req.body;
  if (!name || !point_cost) {
    return res.status(400).json({ success: false, message: 'Nama souvenir dan poin penukaran wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO souvenirs (name, point_cost, stock, description, image_url) VALUES (?, ?, ?, ?, ?)',
      [name, point_cost, stock || 0, description || '', image_url || '']
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, name, point_cost }, message: 'Souvenir berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/souvenirs/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, point_cost, stock, description, image_url } = req.body;
  if (!name || !point_cost) {
    return res.status(400).json({ success: false, message: 'Nama souvenir dan poin penukaran wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'UPDATE souvenirs SET name = ?, point_cost = ?, stock = ?, description = ?, image_url = ? WHERE id = ?',
      [name, point_cost, stock || 0, description || '', image_url || '', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Souvenir tidak ditemukan' });
    }

    return res.json({ success: true, message: 'Souvenir berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/souvenirs/:id', async (req, res) => {
  const id = parseInt(req.params.id);

  try {
    const [result] = await dbPool.query('DELETE FROM souvenirs WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Souvenir tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Souvenir berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});


app.post('/api/souvenirs/redeem', async (req, res) => {
  const { customer_id, souvenir_id, qty = 1, notes } = req.body;
  if (!customer_id || !souvenir_id) {
    return res.status(400).json({ success: false, message: 'Pelanggan dan Souvenir wajib dipilih' });
  }

  const redemptionCode = 'RDM-' + new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);

  try {
    const [custRows] = await dbPool.query('SELECT * FROM customers WHERE id = ?', [customer_id]);
    const [souvRows] = await dbPool.query('SELECT * FROM souvenirs WHERE id = ?', [souvenir_id]);

    if (custRows.length === 0 || souvRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pelanggan atau Souvenir tidak ditemukan' });
    }

    const cust = custRows[0];
    const souv = souvRows[0];
    const totalCost = souv.point_cost * qty;

    if (cust.points_balance < totalCost) {
      return res.status(400).json({
        success: false,
        message: `Poin tidak mencukupi. Membutuhkan ${totalCost} poin, saldo: ${cust.points_balance}`
      });
    }
    if (souv.stock < qty) {
      return res.status(400).json({ success: false, message: `Stok souvenir tidak mencukupi` });
    }

    // Insert redemption record
    await dbPool.query(
      'INSERT INTO point_redemptions (redemption_code, customer_id, souvenir_id, souvenir_name, points_spent, qty, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [redemptionCode, customer_id, souvenir_id, souv.name, totalCost, qty, notes || '']
    );

    // Deduct customer points and reduce stock
    await dbPool.query('UPDATE customers SET points_balance = points_balance - ? WHERE id = ?', [totalCost, customer_id]);
    await dbPool.query('UPDATE souvenirs SET stock = stock - ? WHERE id = ?', [qty, souvenir_id]);

    return res.json({
      success: true,
      message: `Penukaran berhasil! ${totalCost} poin ditukarkan dengan ${qty}x ${souv.name}`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// --- CUSTOMER PORTAL ENDPOINTS ---

app.post('/api/customer/login', async (req, res) => {
  const { phone } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, message: 'Nomor telepon/WhatsApp wajib diisi' });
  }

  try {
    const [rows] = await dbPool.query('SELECT * FROM customers WHERE phone = ?', [phone]);
    if (rows.length > 0) {
      return res.json({
        success: true,
        data: { customer: rows[0] },
        message: 'Login berhasil'
      });
    }
    return res.status(404).json({ success: false, message: 'Nomor telepon tidak terdaftar' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/customer/profile', async (req, res) => {
  const customerId = req.query.id;
  if (!customerId) {
    return res.status(400).json({ success: false, message: 'Customer ID wajib disertakan' });
  }

  try {
    const [rows] = await dbPool.query('SELECT * FROM customers WHERE id = ?', [customerId]);
    if (rows.length > 0) {
      return res.json({ success: true, data: rows[0] });
    }
    return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/customer/history', async (req, res) => {
  const customerId = req.query.id;
  if (!customerId) {
    return res.status(400).json({ success: false, message: 'Customer ID wajib disertakan' });
  }

  try {
    const [trxs] = await dbPool.query(
      'SELECT trx_code as ref_code, package_name, visitors_count, amount, items_detail, points_earned as points, created_at as date FROM transactions WHERE customer_id = ?',
      [customerId]
    );
    const [rdms] = await dbPool.query(
      'SELECT redemption_code as ref_code, souvenir_name, points_spent as points, qty, status, created_at as date FROM point_redemptions WHERE customer_id = ?',
      [customerId]
    );

    const formattedTrxs = trxs.map(t => {
      let items = [];
      try {
        if (t.items_detail) items = JSON.parse(t.items_detail);
      } catch (e) {
        items = [];
      }
      return {
        type: 'earn',
        description: `Kunjungan ${t.visitors_count > 1 ? `${t.visitors_count} Anak: ` : ''}${t.package_name}`,
        points: t.points,
        visitors_count: t.visitors_count || 1,
        amount: t.amount,
        items_detail: items,
        date: t.date,
        ref_code: t.ref_code
      };
    });

    const formattedRdms = rdms.map(r => ({
      type: 'redeem',
      description: `Tukar Souvenir ${r.souvenir_name} (x${r.qty})`,
      points: r.points,
      date: r.date,
      ref_code: r.ref_code,
      status: r.status
    }));

    const history = [...formattedTrxs, ...formattedRdms].sort((a, b) => new Date(b.date) - new Date(a.date));
    return res.json({ success: true, data: history });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/customer/redeem', async (req, res) => {
  const { customer_id, souvenir_id, qty = 1, notes } = req.body;
  if (!customer_id || !souvenir_id) {
    return res.status(400).json({ success: false, message: 'Pelanggan dan Souvenir wajib dipilih' });
  }

  const redemptionCode = 'RDM-ONLINE-' + new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);

  try {
    const [custRows] = await dbPool.query('SELECT * FROM customers WHERE id = ?', [customer_id]);
    const [souvRows] = await dbPool.query('SELECT * FROM souvenirs WHERE id = ?', [souvenir_id]);

    if (custRows.length === 0 || souvRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pelanggan atau Souvenir tidak ditemukan' });
    }

    const cust = custRows[0];
    const souv = souvRows[0];
    const totalCost = souv.point_cost * qty;

    if (cust.points_balance < totalCost) {
      return res.status(400).json({
        success: false,
        message: `Poin tidak mencukupi. Membutuhkan ${totalCost} poin, saldo Anda: ${cust.points_balance}`
      });
    }
    if (souv.stock < qty) {
      return res.status(400).json({ success: false, message: `Stok souvenir tidak mencukupi` });
    }

    // Insert redemption record with status 'pending'
    await dbPool.query(
      'INSERT INTO point_redemptions (redemption_code, customer_id, souvenir_id, souvenir_name, points_spent, qty, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [redemptionCode, customer_id, souvenir_id, souv.name, totalCost, qty, 'pending', notes || '']
    );

    // Deduct customer points and reduce stock
    await dbPool.query('UPDATE customers SET points_balance = points_balance - ? WHERE id = ?', [totalCost, customer_id]);
    await dbPool.query('UPDATE souvenirs SET stock = stock - ? WHERE id = ?', [qty, souvenir_id]);

    return res.json({
      success: true,
      message: `Penukaran diajukan! Silakan ambil di playground dengan kode: ${redemptionCode}`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// --- ADMIN REDEMPTION MANAGEMENT ENDPOINTS ---

app.get('/api/souvenirs/redemptions', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);

  try {
    let countSql = 'SELECT COUNT(*) as count FROM point_redemptions r JOIN customers c ON r.customer_id = c.id';
    let sql = 'SELECT r.*, c.parent_name as customer_name, c.child_name, c.phone FROM point_redemptions r JOIN customers c ON r.customer_id = c.id';
    let params = [];

    if (search) {
      countSql += ' WHERE r.souvenir_name LIKE ? OR c.parent_name LIKE ? OR r.redemption_code LIKE ?';
      sql += ' WHERE r.souvenir_name LIKE ? OR c.parent_name LIKE ? OR r.redemption_code LIKE ?';
      const searchWild = `%${search}%`;
      params = [searchWild, searchWild, searchWild];
    }

    sql += ' ORDER BY r.created_at DESC';

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].count;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/souvenirs/redemptions/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    await dbPool.query('UPDATE point_redemptions SET status = ? WHERE id = ?', [status, id]);
    return res.json({ success: true, message: `Status berhasil diubah menjadi ${status}` });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Staff Attendance endpoints
app.get('/api/attendance', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const range = resolveDateRange(req.query, null);

  try {
    let sql = 'SELECT * FROM staff_attendance';
    let countSql = 'SELECT COUNT(*) as total FROM staff_attendance';
    const params = [];
    const conditions = [];

    if (range.hasFilter) {
      conditions.push('attendance_date >= ? AND attendance_date <= ?');
      params.push(range.startDate, range.endDate);
    }
    if (search) {
      conditions.push('(staff_name LIKE ? OR notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
      countSql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY attendance_date DESC, id DESC LIMIT ? OFFSET ?';

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Admin Manual Create Attendance
app.post('/api/attendance', async (req, res) => {
  const { user_id, staff_name, attendance_date, check_in_time, check_out_time, status, notes } = req.body;
  if (!staff_name || !attendance_date) {
    return res.status(400).json({ success: false, message: 'Nama staf dan tanggal presensi wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO staff_attendance (user_id, staff_name, attendance_date, check_in_time, check_out_time, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [user_id || 1, staff_name, attendance_date, check_in_time || '08:00:00', check_out_time || null, status || 'present', notes || '']
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, staff_name, attendance_date }, message: 'Data presensi berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Admin Update Attendance
app.put('/api/attendance/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { staff_name, attendance_date, check_in_time, check_out_time, status, notes } = req.body;

  try {
    await dbPool.query(
      'UPDATE staff_attendance SET staff_name = ?, attendance_date = ?, check_in_time = ?, check_out_time = ?, status = ?, notes = ? WHERE id = ?',
      [staff_name, attendance_date, check_in_time, check_out_time, status, notes, id]
    );
    return res.json({ success: true, message: 'Data presensi berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Admin Delete Attendance
app.delete('/api/attendance/:id', async (req, res) => {
  const id = parseInt(req.params.id);

  try {
    await dbPool.query('DELETE FROM staff_attendance WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Data presensi berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});


app.post('/api/attendance/check-in', async (req, res) => {
  const { user_id, staff_name, notes, photo_url } = req.body;
  const today = new Date().toISOString().split('T')[0];
  const nowTime = new Date().toTimeString().split(' ')[0];

  try {
    const [existing] = await dbPool.query(
      'SELECT id FROM staff_attendance WHERE user_id = ? AND attendance_date = ?',
      [user_id, today]
    );
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Anda sudah Check-In hari ini' });
    }

    const status = parseInt(nowTime.split(':')[0]) >= 9 ? 'late' : 'present';

    const [result] = await dbPool.query(
      'INSERT INTO staff_attendance (user_id, staff_name, attendance_date, check_in_time, status, notes, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [user_id, staff_name, today, nowTime, status, notes || '', photo_url || '']
    );

    return res.status(201).json({ success: true, data: { id: result.insertId, check_in_time: nowTime }, message: `Check-In berhasil jam ${nowTime}` });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/attendance/check-out', async (req, res) => {
  const { user_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  const nowTime = new Date().toTimeString().split(' ')[0];

  try {
    const [rec] = await dbPool.query(
      'SELECT id FROM staff_attendance WHERE user_id = ? AND attendance_date = ?',
      [user_id, today]
    );
    if (rec.length === 0) {
      return res.status(404).json({ success: false, message: 'Belum ada data Check-In hari ini' });
    }

    await dbPool.query('UPDATE staff_attendance SET check_out_time = ? WHERE id = ?', [nowTime, rec[0].id]);
    return res.json({ success: true, message: `Check-Out berhasil jam ${nowTime}` });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Expenses endpoints
app.get('/api/expenses', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const range = resolveDateRange(req.query, null);
  const category = req.query.category ? String(req.query.category).trim() : '';

  try {
    const conditions = [];
    const params = [];

    if (range.hasFilter) {
      conditions.push('expense_date >= ? AND expense_date <= ?');
      params.push(range.startDate, range.endDate);
    }
    if (category) {
      conditions.push('category = ?');
      params.push(category);
    }
    if (search) {
      conditions.push('(title LIKE ? OR category LIKE ? OR description LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const countSql = `SELECT COUNT(*) as total FROM expenses${whereClause}`;
    const sql = `SELECT * FROM expenses${whereClause} ORDER BY expense_date DESC, id DESC LIMIT ? OFFSET ?`;

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/expenses', async (req, res) => {
  const { title, category, amount, expense_date, description } = req.body;
  if (!title || !amount) {
    return res.status(400).json({ success: false, message: 'Judul pengeluaran dan jumlah nominal wajib diisi' });
  }

  const dateVal = isValidDateStr(expense_date) ? expense_date : formatLocalDate(new Date());

  try {
    const [result] = await dbPool.query(
      'INSERT INTO expenses (title, category, amount, expense_date, description) VALUES (?, ?, ?, ?, ?)',
      [title, category || 'Operasional', amount, dateVal, description || '']
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, title, amount }, message: 'Pengeluaran berhasil dicatat' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/expenses/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { title, category, amount, expense_date, description } = req.body;
  if (!title || !amount) {
    return res.status(400).json({ success: false, message: 'Judul pengeluaran dan jumlah nominal wajib diisi' });
  }

  const dateVal = isValidDateStr(expense_date) ? expense_date : formatLocalDate(new Date());

  try {
    const [result] = await dbPool.query(
      'UPDATE expenses SET title = ?, category = ?, amount = ?, expense_date = ?, description = ? WHERE id = ?',
      [title, category || 'Operasional', amount, dateVal, description || '', id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Data pengeluaran tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Pengeluaran berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/expenses/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    await dbPool.query('DELETE FROM expenses WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Pengeluaran berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Admin Reports Endpoints (Visitor, Attendance, Finance)
app.get('/api/reports/visitors', async (req, res) => {
  const range = resolveDateRange(req.query, 'daily');
  const { page, limit, offset, search } = getPaginationParams(req);

  try {
    const conditions = [];
    const params = [];

    if (range.hasFilter) {
      conditions.push('t.created_at >= ? AND t.created_at <= ?');
      params.push(`${range.startDate} 00:00:00`, `${range.endDate} 23:59:59`);
    }
    if (search) {
      conditions.push('(t.trx_code LIKE ? OR c.parent_name LIKE ? OR c.child_name LIKE ? OR t.package_name LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';

    const [stats] = await dbPool.query(
      `SELECT COALESCE(SUM(COALESCE(t.visitors_count, 1)), 0) as total_visitors,
              COALESCE(SUM(t.points_earned), 0) as total_points,
              COUNT(*) as total_transactions,
              COALESCE(SUM(t.amount), 0) as total_amount
       FROM transactions t
       JOIN customers c ON t.customer_id = c.id
       ${whereClause}`,
      params
    );

    const [recent] = await dbPool.query(
      `SELECT t.*, CONCAT(c.parent_name, ' (', c.child_name, ')') as customer_name
       FROM transactions t
       JOIN customers c ON t.customer_id = c.id
       ${whereClause}
       ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const parsedRecent = recent.map(r => {
      let items = [];
      try {
        if (r.items_detail) items = JSON.parse(r.items_detail);
      } catch (e) {
        items = [];
      }
      return {
        ...r,
        visitors_count: r.visitors_count || 1,
        items_detail: items
      };
    });

    const total = Number(stats[0].total_transactions) || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    return res.json({
      success: true,
      data: {
        period: range.period,
        range: { start_date: range.startDate, end_date: range.endDate },
        total_visitors: Number(stats[0].total_visitors) || 0,
        total_points_awarded: Number(stats[0].total_points) || 0,
        total_transactions: total,
        total_amount: parseFloat(stats[0].total_amount || 0),
        recent_visitors: parsedRecent
      },
      pagination: { page, limit, total, totalPages }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/reports/visitors/history', async (req, res) => {
  const currentYear = new Date().getFullYear();
  const parsedYear = parseInt(req.query.year, 10);
  const targetYear = !Number.isNaN(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? parsedYear : currentYear;
  const groupBy = req.query.group_by === 'day' ? 'day' : 'month';

  try {
    const [yearRows] = await dbPool.query(
      'SELECT DISTINCT YEAR(created_at) as yr FROM transactions WHERE created_at IS NOT NULL ORDER BY yr DESC'
    );
    const yearSet = new Set([currentYear]);
    yearRows.forEach(r => { if (r.yr) yearSet.add(Number(r.yr)); });
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    if (groupBy === 'day') {
      const range = resolveDateRange(req.query, 'monthly');
      let whereClause = '';
      const params = [];
      if (range.hasFilter) {
        whereClause = 'WHERE created_at >= ? AND created_at <= ?';
        params.push(`${range.startDate} 00:00:00`, `${range.endDate} 23:59:59`);
      }

      const [dayRows] = await dbPool.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') as date,
                COALESCE(SUM(COALESCE(visitors_count, 1)), 0) as total_visitors,
                COUNT(*) as transaction_count,
                COALESCE(SUM(points_earned), 0) as total_points,
                COALESCE(SUM(amount), 0) as total_amount
         FROM transactions
         ${whereClause}
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
         ORDER BY date DESC`,
        params
      );

      const days = dayRows.map(r => ({
        date: r.date,
        total_visitors: Number(r.total_visitors) || 0,
        transaction_count: Number(r.transaction_count) || 0,
        total_points: Number(r.total_points) || 0,
        total_amount: parseFloat(r.total_amount || 0)
      }));

      return res.json({
        success: true,
        data: { group_by: 'day', range: { start_date: range.startDate, end_date: range.endDate }, days, available_years: availableYears }
      });
    }

    const [monthRows] = await dbPool.query(
      `SELECT MONTH(created_at) as month,
              COALESCE(SUM(COALESCE(visitors_count, 1)), 0) as total_visitors,
              COUNT(*) as transaction_count,
              COALESCE(SUM(points_earned), 0) as total_points,
              COALESCE(SUM(amount), 0) as total_amount
       FROM transactions
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY MONTH(created_at)`,
      [`${targetYear}-01-01 00:00:00`, `${targetYear}-12-31 23:59:59`]
    );

    const months = MONTH_NAMES_ID.map((name, idx) => ({
      month: idx + 1,
      month_name: name,
      year: targetYear,
      total_visitors: 0,
      transaction_count: 0,
      total_points: 0,
      total_amount: 0
    }));

    monthRows.forEach(r => {
      const m = Number(r.month);
      if (m >= 1 && m <= 12) {
        months[m - 1] = {
          month: m,
          month_name: MONTH_NAMES_ID[m - 1],
          year: targetYear,
          total_visitors: Number(r.total_visitors) || 0,
          transaction_count: Number(r.transaction_count) || 0,
          total_points: Number(r.total_points) || 0,
          total_amount: parseFloat(r.total_amount || 0)
        };
      }
    });

    const yearlyTotals = months.reduce((acc, m) => ({
      total_visitors: acc.total_visitors + m.total_visitors,
      transaction_count: acc.transaction_count + m.transaction_count,
      total_points: acc.total_points + m.total_points,
      total_amount: acc.total_amount + m.total_amount
    }), { total_visitors: 0, transaction_count: 0, total_points: 0, total_amount: 0 });

    return res.json({
      success: true,
      data: { group_by: 'month', year: targetYear, months, yearly_totals: yearlyTotals, available_years: availableYears }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/reports/finance', async (req, res) => {
  const range = resolveDateRange(req.query, 'monthly');

  try {
    let dateFilterTrx = '1=1';
    let dateFilterExp = '1=1';
    const trxParams = [];
    const expParams = [];

    if (range.hasFilter) {
      dateFilterTrx = 't.created_at >= ? AND t.created_at <= ?';
      trxParams.push(`${range.startDate} 00:00:00`, `${range.endDate} 23:59:59`);
      dateFilterExp = 'expense_date >= ? AND expense_date <= ?';
      expParams.push(range.startDate, range.endDate);
    }

    const [rev] = await dbPool.query(
      `SELECT COALESCE(SUM(t.amount), 0) as total_rev,
              COUNT(*) as count,
              COALESCE(SUM(COALESCE(t.visitors_count, 1)), 0) as total_visitors
       FROM transactions t WHERE ${dateFilterTrx}`,
      trxParams
    );
    const [exp] = await dbPool.query(
      `SELECT COALESCE(SUM(amount), 0) as total_exp, COUNT(*) as count
       FROM expenses WHERE ${dateFilterExp}`,
      expParams
    );
    const [paymentRows] = await dbPool.query(
      `SELECT LOWER(COALESCE(payment_method, 'qris')) as payment_method,
              COALESCE(SUM(amount), 0) as total,
              COUNT(*) as count
       FROM transactions t WHERE ${dateFilterTrx}
       GROUP BY LOWER(COALESCE(payment_method, 'qris'))`,
      trxParams
    );
    const [catRows] = await dbPool.query(
      `SELECT COALESCE(category, 'Operasional') as category,
              COALESCE(SUM(amount), 0) as total,
              COUNT(*) as count
       FROM expenses WHERE ${dateFilterExp}
       GROUP BY COALESCE(category, 'Operasional')`,
      expParams
    );

    const totalRevenue = parseFloat(rev[0].total_rev || 0);
    const totalExpenses = parseFloat(exp[0].total_exp || 0);

    return res.json({
      success: true,
      data: {
        period: range.period,
        range: { start_date: range.startDate, end_date: range.endDate },
        total_revenue: totalRevenue,
        total_expenses: totalExpenses,
        net_profit: totalRevenue - totalExpenses,
        transaction_count: Number(rev[0].count) || 0,
        expense_count: Number(exp[0].count) || 0,
        total_visitors: Number(rev[0].total_visitors) || 0,
        payment_breakdown: paymentRows.map(p => ({
          payment_method: p.payment_method,
          total: parseFloat(p.total || 0),
          count: Number(p.count) || 0
        })),
        expense_by_category: catRows.map(c => ({
          category: c.category,
          total: parseFloat(c.total || 0),
          count: Number(c.count) || 0
        }))
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/reports/finance/history', async (req, res) => {
  const currentYear = new Date().getFullYear();
  const parsedYear = parseInt(req.query.year, 10);
  const targetYear = !Number.isNaN(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? parsedYear : currentYear;
  const groupBy = req.query.group_by === 'day' ? 'day' : 'month';

  try {
    const [yearRows] = await dbPool.query(`
      SELECT DISTINCT yr FROM (
        SELECT YEAR(created_at) AS yr FROM transactions WHERE created_at IS NOT NULL
        UNION
        SELECT YEAR(expense_date) AS yr FROM expenses WHERE expense_date IS NOT NULL
      ) AS yrs ORDER BY yr DESC
    `);
    const yearSet = new Set([currentYear]);
    yearRows.forEach(r => { if (r.yr) yearSet.add(Number(r.yr)); });
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    if (groupBy === 'day') {
      const range = resolveDateRange(req.query, 'monthly');
      let trxWhere = '';
      let expWhere = '';
      const trxParams = [];
      const expParams = [];

      if (range.hasFilter) {
        trxWhere = 'WHERE created_at >= ? AND created_at <= ?';
        trxParams.push(`${range.startDate} 00:00:00`, `${range.endDate} 23:59:59`);
        expWhere = 'WHERE expense_date >= ? AND expense_date <= ?';
        expParams.push(range.startDate, range.endDate);
      }

      const [revDays] = await dbPool.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') as date,
                COALESCE(SUM(amount), 0) as total_revenue,
                COUNT(*) as transaction_count,
                COALESCE(SUM(COALESCE(visitors_count, 1)), 0) as total_visitors
         FROM transactions
         ${trxWhere}
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')`,
        trxParams
      );

      const [expDays] = await dbPool.query(
        `SELECT DATE_FORMAT(expense_date, '%Y-%m-%d') as date,
                COALESCE(SUM(amount), 0) as total_expenses,
                COUNT(*) as expense_count
         FROM expenses
         ${expWhere}
         GROUP BY DATE_FORMAT(expense_date, '%Y-%m-%d')`,
        expParams
      );

      const dayMap = new Map();
      const ensureDay = (ds) => {
        if (!dayMap.has(ds)) {
          dayMap.set(ds, {
            date: ds,
            total_revenue: 0,
            total_expenses: 0,
            net_profit: 0,
            transaction_count: 0,
            expense_count: 0,
            total_visitors: 0
          });
        }
        return dayMap.get(ds);
      };

      revDays.forEach(r => {
        const curr = ensureDay(r.date);
        curr.total_revenue = parseFloat(r.total_revenue || 0);
        curr.transaction_count = Number(r.transaction_count) || 0;
        curr.total_visitors = Number(r.total_visitors) || 0;
      });

      expDays.forEach(e => {
        const curr = ensureDay(e.date);
        curr.total_expenses = parseFloat(e.total_expenses || 0);
        curr.expense_count = Number(e.expense_count) || 0;
      });

      const days = Array.from(dayMap.values())
        .map(d => ({ ...d, net_profit: d.total_revenue - d.total_expenses }))
        .sort((a, b) => b.date.localeCompare(a.date));

      return res.json({
        success: true,
        data: { group_by: 'day', range: { start_date: range.startDate, end_date: range.endDate }, days, available_years: availableYears }
      });
    }

    const [revMonths] = await dbPool.query(
      `SELECT MONTH(created_at) as month,
              COALESCE(SUM(amount), 0) as total_revenue,
              COUNT(*) as transaction_count,
              COALESCE(SUM(COALESCE(visitors_count, 1)), 0) as total_visitors
       FROM transactions
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY MONTH(created_at)`,
      [`${targetYear}-01-01 00:00:00`, `${targetYear}-12-31 23:59:59`]
    );

    const [expMonths] = await dbPool.query(
      `SELECT MONTH(expense_date) as month,
              COALESCE(SUM(amount), 0) as total_expenses,
              COUNT(*) as expense_count
       FROM expenses
       WHERE expense_date >= ? AND expense_date <= ?
       GROUP BY MONTH(expense_date)`,
      [`${targetYear}-01-01`, `${targetYear}-12-31`]
    );

    const months = MONTH_NAMES_ID.map((name, idx) => ({
      month: idx + 1,
      month_name: name,
      year: targetYear,
      total_revenue: 0,
      total_expenses: 0,
      net_profit: 0,
      transaction_count: 0,
      expense_count: 0,
      total_visitors: 0
    }));

    revMonths.forEach(r => {
      const m = Number(r.month);
      if (m >= 1 && m <= 12) {
        months[m - 1].total_revenue = parseFloat(r.total_revenue || 0);
        months[m - 1].transaction_count = Number(r.transaction_count) || 0;
        months[m - 1].total_visitors = Number(r.total_visitors) || 0;
      }
    });

    expMonths.forEach(e => {
      const m = Number(e.month);
      if (m >= 1 && m <= 12) {
        months[m - 1].total_expenses = parseFloat(e.total_expenses || 0);
        months[m - 1].expense_count = Number(e.expense_count) || 0;
      }
    });

    months.forEach(m => {
      m.net_profit = m.total_revenue - m.total_expenses;
    });

    const yearlyTotals = months.reduce((acc, m) => ({
      total_revenue: acc.total_revenue + m.total_revenue,
      total_expenses: acc.total_expenses + m.total_expenses,
      net_profit: acc.net_profit + m.net_profit,
      transaction_count: acc.transaction_count + m.transaction_count,
      expense_count: acc.expense_count + m.expense_count,
      total_visitors: acc.total_visitors + m.total_visitors
    }), { total_revenue: 0, total_expenses: 0, net_profit: 0, transaction_count: 0, expense_count: 0, total_visitors: 0 });

    return res.json({
      success: true,
      data: { group_by: 'month', year: targetYear, months, yearly_totals: yearlyTotals, available_years: availableYears }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Activities / Articles endpoints
app.get('/api/activities', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);

  try {
    let sql = 'SELECT * FROM activities';
    let countSql = 'SELECT COUNT(*) as total FROM activities';
    const params = [];

    if (search) {
      sql += ' WHERE title LIKE ? OR category LIKE ? OR description LIKE ?';
      countSql += ' WHERE title LIKE ? OR category LIKE ? OR description LIKE ?';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);
    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.get('/api/activities/:id', async (req, res) => {
  const id = parseInt(req.params.id);

  try {
    const [rows] = await dbPool.query('SELECT * FROM activities WHERE id = ?', [id]);
    if (rows.length > 0) return res.json({ success: true, data: rows[0] });
    return res.status(404).json({ success: false, message: 'Kegiatan tidak ditemukan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/activities', async (req, res) => {
  const { title, category, cover_image, description, author, event_date } = req.body;
  if (!title) {
    return res.status(400).json({ success: false, message: 'Judul kegiatan wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO activities (title, category, cover_image, description, author, event_date) VALUES (?, ?, ?, ?, ?, ?)',
      [title, category || 'Kegiatan', cover_image || '', description || '', author || 'Admin Kinderfun', event_date || null]
    );
    return res.status(201).json({ success: true, data: { id: result.insertId, title }, message: 'Kegiatan berhasil ditambahkan' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/activities/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { title, category, cover_image, description, author, event_date } = req.body;

  if (!title) {
    return res.status(400).json({ success: false, message: 'Judul kegiatan wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'UPDATE activities SET title = ?, category = ?, cover_image = ?, description = ?, author = ?, event_date = ? WHERE id = ?',
      [title, category || 'Kegiatan', cover_image || '', description || '', author || 'Admin Kinderfun', event_date || null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Kegiatan tidak ditemukan' });
    }

    return res.json({ success: true, message: 'Kegiatan berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/activities/:id', async (req, res) => {
  const id = parseInt(req.params.id);

  try {
    const [result] = await dbPool.query('DELETE FROM activities WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Kegiatan tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Kegiatan berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Add-on items endpoints (Kaos Kaki, Minuman, Snack, dll)
app.get('/api/addons', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const activeOnly = req.query.active_only === 'true' || req.query.active_only === '1';

  try {
    const conditions = [];
    const params = [];

    if (activeOnly) {
      conditions.push('is_active = 1');
    }
    if (search) {
      conditions.push('(name LIKE ? OR category LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const countSql = `SELECT COUNT(*) as total FROM addon_items${whereClause}`;
    const sql = `SELECT * FROM addon_items${whereClause} ORDER BY id ASC LIMIT ? OFFSET ?`;

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);
    return res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages } });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/addons', async (req, res) => {
  const { name, category, price, is_active } = req.body;
  if (!name || price === undefined || price === '') {
    return res.status(400).json({ success: false, message: 'Nama barang dan harga wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'INSERT INTO addon_items (name, category, price, is_active) VALUES (?, ?, ?, ?)',
      [String(name).trim(), category || 'Barang', parseFloat(price) || 0, is_active === false || is_active === 0 ? 0 : 1]
    );
    return res.status(201).json({
      success: true,
      data: { id: result.insertId, name, category: category || 'Barang', price: parseFloat(price) || 0 },
      message: 'Barang tambahan berhasil ditambahkan'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/addons/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, category, price, is_active } = req.body;
  if (!name || price === undefined || price === '') {
    return res.status(400).json({ success: false, message: 'Nama barang dan harga wajib diisi' });
  }

  try {
    const [result] = await dbPool.query(
      'UPDATE addon_items SET name = ?, category = ?, price = ?, is_active = ? WHERE id = ?',
      [String(name).trim(), category || 'Barang', parseFloat(price) || 0, is_active === false || is_active === 0 ? 0 : 1, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Data barang tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Harga barang berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/addons/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const [result] = await dbPool.query('DELETE FROM addon_items WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Data barang tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Barang tambahan berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Yatim Happy Day POS Program endpoints (Gratis setiap hari Kamis, tanpa pembayaran & tanpa poin)
app.get('/api/yatim-happy-day', async (req, res) => {
  const { page, limit, offset, search } = getPaginationParams(req);
  const range = resolveDateRange(req.query, null);
  const playDate = isValidDateStr(req.query.play_date) ? req.query.play_date.trim() : '';

  try {
    const [quotaRows] = await dbPool.query(
      "SELECT setting_value FROM settings WHERE setting_key = 'yatim_weekly_quota' LIMIT 1"
    );
    const weeklyQuota = quotaRows.length > 0 ? Math.max(1, parseInt(quotaRows[0].setting_value, 10) || 10) : 10;

    const conditions = [];
    const params = [];

    if (playDate) {
      conditions.push('play_date = ?');
      params.push(playDate);
    } else if (range.hasFilter) {
      conditions.push('play_date >= ? AND play_date <= ?');
      params.push(range.startDate, range.endDate);
    }

    if (search) {
      conditions.push('(child_name LIKE ? OR nik LIKE ? OR voucher_code LIKE ? OR companion_phone LIKE ? OR address LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const countSql = `SELECT COUNT(*) as total FROM yatim_happy_day${whereClause}`;
    const sql = `SELECT * FROM yatim_happy_day${whereClause} ORDER BY play_date DESC, id DESC LIMIT ? OFFSET ?`;

    const [countRows] = await dbPool.query(countSql, params);
    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit) || 1;

    const [rows] = await dbPool.query(sql, [...params, limit, offset]);

    let usedForDate = 0;
    if (playDate) {
      const [dateCountRows] = await dbPool.query(
        'SELECT COUNT(*) as total FROM yatim_happy_day WHERE play_date = ?',
        [playDate]
      );
      usedForDate = Number(dateCountRows[0].total) || 0;
    }

    return res.json({
      success: true,
      data: rows,
      meta: {
        quota: weeklyQuota,
        used_for_date: usedForDate,
        remaining_for_date: Math.max(0, weeklyQuota - usedForDate)
      },
      pagination: { page, limit, total, totalPages }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.post('/api/yatim-happy-day', async (req, res) => {
  const { nik, child_name, age, companion_phone, address, play_date, status, notes, voucher_code } = req.body;
  if (!child_name || !age || !companion_phone || !address) {
    return res.status(400).json({
      success: false,
      message: 'Nama anak, usia, no HP pendamping, dan alamat wajib diisi'
    });
  }

  const parsedAge = parseInt(age, 10);
  if (Number.isNaN(parsedAge) || parsedAge < 1 || parsedAge > 17) {
    return res.status(400).json({ success: false, message: 'Usia anak harus antara 1 - 17 tahun' });
  }

  const cleanNik = nik ? String(nik).trim() : '';
  const targetDate = isValidDateStr(play_date) ? play_date.trim() : formatLocalDate(new Date());

  try {
    const [quotaRows] = await dbPool.query(
      "SELECT setting_value FROM settings WHERE setting_key = 'yatim_weekly_quota' LIMIT 1"
    );
    const weeklyQuota = quotaRows.length > 0 ? Math.max(1, parseInt(quotaRows[0].setting_value, 10) || 10) : 10;

    const [countRows] = await dbPool.query(
      'SELECT COUNT(*) as total FROM yatim_happy_day WHERE play_date = ?',
      [targetDate]
    );
    const usedCount = Number(countRows[0].total) || 0;

    if (usedCount >= weeklyQuota) {
      return res.status(400).json({
        success: false,
        message: `Kuota Yatim Happy Day untuk tanggal ${targetDate} sudah penuh (maksimal ${weeklyQuota} anak)`
      });
    }

    const generatedCode = voucher_code && String(voucher_code).trim()
      ? String(voucher_code).trim().toUpperCase()
      : `KF-YHD-${targetDate.replace(/-/g, '')}-${String(usedCount + 1).padStart(3, '0')}-${Math.floor(100 + Math.random() * 900)}`;

    const validStatus = status === 'registered' ? 'registered' : 'played';

    const [result] = await dbPool.query(
      `INSERT INTO yatim_happy_day (voucher_code, nik, child_name, age, companion_phone, address, play_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [generatedCode, cleanNik, String(child_name).trim(), parsedAge, String(companion_phone).trim(), String(address).trim(), targetDate, validStatus, notes || '']
    );

    return res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        voucher_code: generatedCode,
        nik: cleanNik,
        child_name: String(child_name).trim(),
        age: parsedAge,
        companion_phone: String(companion_phone).trim(),
        address: String(address).trim(),
        play_date: targetDate,
        status: validStatus,
        notes: notes || ''
      },
      message: `Data Yatim Happy Day berhasil disimpan! Kode Voucher: ${generatedCode}`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/yatim-happy-day/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { nik, child_name, age, companion_phone, address, play_date, status, notes } = req.body;
  if (!child_name || !age || !companion_phone || !address) {
    return res.status(400).json({
      success: false,
      message: 'Nama anak, usia, no HP pendamping, dan alamat wajib diisi'
    });
  }

  const parsedAge = parseInt(age, 10);
  if (Number.isNaN(parsedAge) || parsedAge < 1 || parsedAge > 17) {
    return res.status(400).json({ success: false, message: 'Usia anak harus antara 1 - 17 tahun' });
  }

  const cleanNik = nik ? String(nik).trim() : '';
  const targetDate = isValidDateStr(play_date) ? play_date.trim() : formatLocalDate(new Date());
  const validStatus = status === 'registered' ? 'registered' : 'played';

  try {
    const [existingRows] = await dbPool.query('SELECT play_date FROM yatim_happy_day WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta Yatim Happy Day tidak ditemukan' });
    }

    if (existingRows[0].play_date !== targetDate) {
      const [quotaRows] = await dbPool.query(
        "SELECT setting_value FROM settings WHERE setting_key = 'yatim_weekly_quota' LIMIT 1"
      );
      const weeklyQuota = quotaRows.length > 0 ? Math.max(1, parseInt(quotaRows[0].setting_value, 10) || 10) : 10;
      const [countRows] = await dbPool.query(
        'SELECT COUNT(*) as total FROM yatim_happy_day WHERE play_date = ? AND id <> ?',
        [targetDate, id]
      );
      if ((Number(countRows[0].total) || 0) >= weeklyQuota) {
        return res.status(400).json({
          success: false,
          message: `Kuota Yatim Happy Day untuk tanggal ${targetDate} sudah penuh (maksimal ${weeklyQuota} anak)`
        });
      }
    }

    await dbPool.query(
      `UPDATE yatim_happy_day
       SET nik = ?, child_name = ?, age = ?, companion_phone = ?, address = ?, play_date = ?, status = ?, notes = ?
       WHERE id = ?`,
      [cleanNik, String(child_name).trim(), parsedAge, String(companion_phone).trim(), String(address).trim(), targetDate, validStatus, notes || '', id]
    );

    return res.json({ success: true, message: 'Data peserta Yatim Happy Day berhasil diperbarui' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.delete('/api/yatim-happy-day/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const [result] = await dbPool.query('DELETE FROM yatim_happy_day WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta Yatim Happy Day tidak ditemukan' });
    }
    return res.json({ success: true, message: 'Data peserta Yatim Happy Day berhasil dihapus' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Settings endpoints
app.get('/api/settings', async (req, res) => {
  try {
    const [rows] = await dbPool.query('SELECT setting_key, setting_value FROM settings');
    const settingsMap = {};
    rows.forEach(r => {
      settingsMap[r.setting_key] = r.setting_value;
    });
    return res.json({ success: true, data: settingsMap });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

app.put('/api/settings', async (req, res) => {
  const { default_visit_points, yatim_weekly_quota } = req.body;

  if (default_visit_points === undefined && yatim_weekly_quota === undefined) {
    return res.status(400).json({ success: false, message: 'Minimal satu pengaturan wajib diisi' });
  }

  try {
    if (default_visit_points !== undefined) {
      const valStr = String(Math.max(0, parseInt(default_visit_points, 10) || 10));
      await dbPool.query(
        `INSERT INTO settings (setting_key, setting_value, description)
         VALUES ('default_visit_points', ?, 'Default poin reward per transaksi kunjungan')
         ON DUPLICATE KEY UPDATE setting_value = ?`,
        [valStr, valStr]
      );
    }

    if (yatim_weekly_quota !== undefined) {
      const quotaStr = String(Math.max(1, parseInt(yatim_weekly_quota, 10) || 10));
      await dbPool.query(
        `INSERT INTO settings (setting_key, setting_value, description)
         VALUES ('yatim_weekly_quota', ?, 'Kuota maksimal program Yatim Happy Day setiap hari Kamis')
         ON DUPLICATE KEY UPDATE setting_value = ?`,
        [quotaStr, quotaStr]
      );
    }

    return res.json({ success: true, message: 'Pengaturan berhasil disimpan!' });
  } catch (err) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Kinderfun Backend Server listening on http://localhost:${PORT}`);
});


