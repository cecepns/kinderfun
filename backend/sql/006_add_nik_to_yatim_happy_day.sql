-- Migration 006: Add nik column to yatim_happy_day table

ALTER TABLE `yatim_happy_day`
  ADD COLUMN IF NOT EXISTS `nik` VARCHAR(20) NULL AFTER `voucher_code`;
