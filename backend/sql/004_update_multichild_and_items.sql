-- Migration: Support Multi-Children per Parent and Additional Items (Kaos Kaki, Minuman, etc.) in Transactions
USE `kinderfun_db`;

-- 1. Modify transactions table to allow nullable package_id, add visitors_count and items_detail
ALTER TABLE `transactions` 
  MODIFY COLUMN `package_id` INT NULL,
  MODIFY COLUMN `package_name` VARCHAR(255) NOT NULL,
  ADD COLUMN `visitors_count` INT DEFAULT 1 AFTER `package_name`,
  ADD COLUMN `items_detail` LONGTEXT NULL AFTER `notes`;

-- 2. Update existing transactions to have default visitors_count = 1
UPDATE `transactions` SET `visitors_count` = 1 WHERE `visitors_count` IS NULL;
