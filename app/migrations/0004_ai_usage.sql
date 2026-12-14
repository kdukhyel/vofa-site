-- Claude bar: one row per request to Claude, to show the month's cost and keep a daily limit.
CREATE TABLE ai_usage (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  user_id INTEGER,
  model TEXT NOT NULL,
  input INTEGER NOT NULL,
  output INTEGER NOT NULL,
  cache_read INTEGER NOT NULL DEFAULT 0,
  cache_write INTEGER NOT NULL DEFAULT 0,
  cost INTEGER NOT NULL            -- micro-USD
);
CREATE INDEX ai_usage_at ON ai_usage(at);
