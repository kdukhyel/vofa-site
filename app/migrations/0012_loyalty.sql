-- Vofa card «بطاقة ڤوفا» (Khalid, 15 Dec 2026): every 5 orders by the same mobile give 20% off the next one (up to 100 SAR),
-- applied by itself on the site by mobile number, no code and no expiry. Counting starts from zero on launch day.
-- extra: orders added by hand (customers who ordered before the launch); tok: the card link vofasweets.com/c/<tok>.
CREATE TABLE loyalty (
  phone TEXT PRIMARY KEY,
  extra INTEGER NOT NULL DEFAULT 0,
  tok TEXT UNIQUE,
  updated_at INTEGER
);
ALTER TABLE orders ADD COLUMN coupon INTEGER NOT NULL DEFAULT 0; -- 1 = this order used a Vofa card gift
ALTER TABLE orders ADD COLUMN disc INTEGER NOT NULL DEFAULT 0;   -- the discount in SAR, already taken off total
INSERT OR IGNORE INTO settings (key, value) VALUES ('loyal_start', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
INSERT OR IGNORE INTO settings (key, value) VALUES ('loyal_on', '1');
