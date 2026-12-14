-- Accounting: expenses and income added by hand (order income is worked out from finished orders),
-- and how an order was paid.
CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,               -- in | out
  day TEXT NOT NULL,                -- YYYY-MM-DD (Riyadh)
  amount INTEGER NOT NULL,          -- halalas (SAR × 100)
  cat TEXT NOT NULL,                -- see CATS in src/accounts.js
  note TEXT,
  pay TEXT,                         -- cash | transfer | card | NULL
  order_ref TEXT,                   -- optional, e.g. tray filling for V-1214-237
  user_id INTEGER,
  user_name TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_day ON entries(day);
ALTER TABLE orders ADD COLUMN pay TEXT;
