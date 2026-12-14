-- Orders added by the team from WhatsApp, a total set by hand, and the tray-filling price.
ALTER TABLE orders ADD COLUMN source TEXT;        -- NULL = the site, 'wa' = added from WhatsApp
ALTER TABLE orders ADD COLUMN total_adj INTEGER;  -- the order's final total set by hand (SAR), NULL = worked out
ALTER TABLE orders ADD COLUMN adj_note TEXT;      -- why (discount, agreed price)
ALTER TABLE orders ADD COLUMN tray_price INTEGER; -- tray filling price (SAR), NULL = not recorded yet
ALTER TABLE orders ADD COLUMN tray_lines TEXT;    -- itemised tray pricing, JSON [{n, q, u}]
