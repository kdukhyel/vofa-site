-- 17 Dec 2026, Khaled's kept list from the store and team app review.
-- S5: the customer's own order page, vofasweets.com/o/<track>. The site makes a long random code with each order;
-- only someone with the link can open the page, which shows no phone number or address.
ALTER TABLE orders ADD COLUMN track TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_track ON orders(track);
-- A11: «غير متوفر حالياً» with an optional return day (YYYY-MM-DD, Riyadh). On that day the item is switched back on.
ALTER TABLE items ADD COLUMN back_on TEXT;
-- S22: a simple per-connection counter (hashed address only), used to limit the Vofa card check on the site.
CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS hits_key_at ON hits(key, at);
