-- Vofa team app: first schema (stage 1 store editor, stage 2 orders)

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,              -- SHA-256 of the cookie token
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  challenge TEXT                    -- pending passkey registration challenge
);

CREATE TABLE login_codes (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE challenges (           -- passkey sign-in challenges (no user yet)
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,              -- credential id (base64url)
  user_id INTEGER NOT NULL REFERENCES users(id),
  public_key TEXT NOT NULL,         -- base64url
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  label TEXT,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,              -- stable id used in customer baskets: basbousa, galash, ...
  pos INTEGER NOT NULL,
  cat TEXT NOT NULL,                -- sweets | dates
  name_ar TEXT NOT NULL,
  short_en TEXT NOT NULL,           -- small English line under the Arabic name
  name_en TEXT NOT NULL,
  desc_ar TEXT NOT NULL,
  desc_en TEXT NOT NULL,
  best INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER
);

CREATE TABLE sizes (
  item_id TEXT NOT NULL REFERENCES items(id),
  id TEXT NOT NULL,                 -- stable size id: s (single), h (half kilo), k (by the kilo)
  pos INTEGER NOT NULL,
  label_ar TEXT NOT NULL DEFAULT '',
  label_en TEXT NOT NULL DEFAULT '',
  price INTEGER,                    -- fixed price; NULL for the kilo size (uses tiers)
  kg INTEGER,                       -- 1 for the kilo size
  PRIMARY KEY (item_id, id)
);

CREATE TABLE tiers (                -- price per kilo by total kilos in the basket
  item_id TEXT NOT NULL REFERENCES items(id),
  kg INTEGER NOT NULL,              -- 1, 2, 3 (3 = 3 kg or more)
  price INTEGER NOT NULL,
  PRIMARY KEY (item_id, kg)
);

CREATE TABLE photos (
  id INTEGER PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id),
  pos INTEGER NOT NULL,
  full TEXT NOT NULL,               -- gallery image: img/g/x.jpg or m/<key>.jpg
  card TEXT,                        -- card image (first photo only for built-in photos)
  zoom REAL NOT NULL DEFAULT 1,
  fx REAL NOT NULL DEFAULT 50,      -- focus point, percent
  fy REAL NOT NULL DEFAULT 50,
  draft INTEGER NOT NULL DEFAULT 0, -- uploaded but not saved with ✓ yet
  created_at INTEGER
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  ref TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ar',
  name TEXT NOT NULL,
  phone TEXT,
  method TEXT NOT NULL,             -- pickup | delivery
  address TEXT,
  day TEXT,                         -- YYYY-MM-DD
  time TEXT,
  tray INTEGER NOT NULL DEFAULT 0,
  gift INTEGER NOT NULL DEFAULT 0,
  send_for INTEGER NOT NULL DEFAULT 0,
  rcp_name TEXT,
  rcp_phone TEXT,
  gift_msg TEXT,
  note TEXT,
  total INTEGER NOT NULL,
  client_total INTEGER,
  status TEXT NOT NULL DEFAULT 'new', -- new | preparing | ready | picked_up | delivered
  paid INTEGER NOT NULL DEFAULT 0,
  confirmed INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT
);
CREATE INDEX orders_updated ON orders(updated_at);
CREATE INDEX orders_ref ON orders(ref);

CREATE TABLE order_lines (
  order_id INTEGER NOT NULL REFERENCES orders(id),
  pos INTEGER NOT NULL,
  item_id TEXT NOT NULL,
  size_id TEXT NOT NULL,
  name TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit INTEGER NOT NULL,
  sum INTEGER NOT NULL
);
CREATE INDEX order_lines_order ON order_lines(order_id);

CREATE TABLE log (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  user_id INTEGER,
  user_name TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT
);
CREATE INDEX log_at ON log(at);

CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
