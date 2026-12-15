-- Inventory and profit per product «المخزون وربح المنتجات» (approved by Khalid, 14 Dec 2026). Off until switched on in «الإعدادات».
-- qty and full in the material's unit; cost in halalas per unit; recipes: the material for ONE unit of an item size.
CREATE TABLE materials (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'كيلو',
  qty REAL NOT NULL DEFAULT 0,
  full REAL NOT NULL DEFAULT 0,      -- the amount when fully stocked (the low warning is a % of it)
  cost INTEGER NOT NULL DEFAULT 0,   -- halalas per unit
  low_sent INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER
);
CREATE TABLE recipes (
  item_id TEXT NOT NULL,
  size_id TEXT NOT NULL,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  qty REAL NOT NULL,
  PRIMARY KEY (item_id, size_id, material_id)
);
CREATE TABLE stock_log (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  material_id INTEGER NOT NULL,
  delta REAL NOT NULL,
  reason TEXT NOT NULL,              -- start | buy | fix | order | back
  order_id INTEGER,
  user_id INTEGER
);
CREATE INDEX stock_log_mat ON stock_log(material_id, ts);
ALTER TABLE orders ADD COLUMN stock_out INTEGER NOT NULL DEFAULT 0; -- 1 = this order's materials were taken out
INSERT OR IGNORE INTO settings (key, value) VALUES ('inv_on', '0');
INSERT OR IGNORE INTO settings (key, value) VALUES ('inv_low', '20');
