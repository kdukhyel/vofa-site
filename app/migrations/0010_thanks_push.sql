-- A push to the team when an order's thank-you message becomes due, 24 hours after it finished (Khalid, 14 Dec 2026).
-- thanks_push: 1 once that push has gone out.
ALTER TABLE orders ADD COLUMN thanks_push INTEGER NOT NULL DEFAULT 0;
