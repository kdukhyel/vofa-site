-- Simple order numbers (Khalid, 14 Dec 2026): 101, 102, 103 … for site and WhatsApp orders alike.
INSERT OR IGNORE INTO settings (key, value) VALUES ('order_seq', '100');
-- Home page steps for a new site order: «تأكيد الطلب», then «الطلب مدفوع؟» (answered once, paid or not).
ALTER TABLE orders ADD COLUMN pay_checked INTEGER NOT NULL DEFAULT 0;
