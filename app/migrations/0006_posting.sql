-- Posting page «إنشر»: published posts, scheduled posts and customer reviews.
CREATE TABLE posts (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,              -- when it was published (ms)
  kind TEXT NOT NULL,               -- post | carousel | reel | story | review
  tone TEXT,                        -- b | c (feed posts only; stories and reviews have none)
  template TEXT,
  caption TEXT,
  product TEXT,                     -- dates | basbousa | galash | baklava | layali | cheesecake
  thumb_key TEXT,                   -- R2 key of a small grid thumbnail
  ig_media_id TEXT,
  reach INTEGER,
  likes INTEGER,
  sched_id INTEGER,
  user_id INTEGER
);
CREATE INDEX posts_ts ON posts(ts);

CREATE TABLE schedule (
  id INTEGER PRIMARY KEY,
  publish_at INTEGER NOT NULL,      -- ms, UTC
  kind TEXT NOT NULL,               -- post | carousel | reel | story | review
  tone TEXT,
  template TEXT,
  story_room INTEGER NOT NULL DEFAULT 0,
  media TEXT,                       -- JSON: originals [{key, type, framing}] (one per carousel slide)
  framing TEXT,                     -- JSON {z, x, y, light, warmth}
  video_edit TEXT,                  -- JSON {start, end, segments}
  audio TEXT,                       -- JSON {key, clip_vol, added_vol}
  cover_time REAL,
  cover_key TEXT,
  out_keys TEXT,                    -- JSON: finished files to publish [key, ...]
  thumb_key TEXT,
  caption TEXT,
  product TEXT,
  review TEXT,                      -- JSON {text, screenshot_key} for review stories
  status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | due | publishing | published | failed
  error TEXT,
  notified INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX schedule_at ON schedule(publish_at);

CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  product TEXT,
  text TEXT NOT NULL,
  story_key TEXT,
  screenshot_key TEXT,              -- the blurred screenshot only (the original is never uploaded)
  shown_on_site INTEGER NOT NULL DEFAULT 1,
  post_id INTEGER
);
