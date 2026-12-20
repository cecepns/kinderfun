-- Migration 005: Package custom points, editable add-on items, and Yatim Happy Day POS program

ALTER TABLE `packages`
  ADD COLUMN IF NOT EXISTS `points_reward` INT NOT NULL DEFAULT 10 AFTER `best_value`;

CREATE TABLE IF NOT EXISTS `addon_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `category` VARCHAR(100) DEFAULT 'Barang',
  `price` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `addon_items` (`name`, `category`, `price`, `is_active`)
SELECT * FROM (
  SELECT 'Kaos Kaki Anak' AS name, 'Kaos Kaki' AS category, 10000.00 AS price, 1 AS is_active
  UNION ALL SELECT 'Kaos Kaki Dewasa/Pendamping', 'Kaos Kaki', 10000.00, 1
  UNION ALL SELECT 'Air Mineral 330ml', 'Minuman', 5000.00, 1
  UNION ALL SELECT 'Susu UHT / Minuman', 'Minuman', 8000.00, 1
  UNION ALL SELECT 'Snack / Biskuit', 'Snack', 10000.00, 1
) AS tmp
WHERE NOT EXISTS (SELECT 1 FROM `addon_items` LIMIT 1);

CREATE TABLE IF NOT EXISTS `yatim_happy_day` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `voucher_code` VARCHAR(50) NOT NULL UNIQUE,
  `nik` VARCHAR(20) NULL,
  `child_name` VARCHAR(100) NOT NULL,
  `age` INT NOT NULL,
  `companion_phone` VARCHAR(30) NOT NULL,
  `address` TEXT NOT NULL,
  `play_date` DATE NOT NULL,
  `status` ENUM('registered', 'played') DEFAULT 'played',
  `notes` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `settings` (`setting_key`, `setting_value`, `description`)
VALUES ('yatim_weekly_quota', '10', 'Kuota maksimal program Yatim Happy Day setiap hari Kamis')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
