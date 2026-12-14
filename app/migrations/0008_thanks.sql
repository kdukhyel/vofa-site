-- Thank-you and review request 24 hours after an order is finished (Khalid, 14 Dec 2026).
-- done_at: when the order reached its last step (delivery: delivered; pickup: picked_up).
-- thanks: 0 not yet, 1 message opened, 2 skipped.
ALTER TABLE orders ADD COLUMN done_at INTEGER;
ALTER TABLE orders ADD COLUMN thanks INTEGER NOT NULL DEFAULT 0;
UPDATE orders SET done_at = updated_at WHERE status = 'delivered' OR (method = 'pickup' AND status = 'picked_up');
