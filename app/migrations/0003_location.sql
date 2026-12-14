-- Delivery location from the site: map pin ("lat,lng") and/or short national address (ABCD1234)
ALTER TABLE orders ADD COLUMN loc TEXT;
ALTER TABLE orders ADD COLUMN naddr TEXT;
