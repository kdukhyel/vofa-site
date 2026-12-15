-- «مادة أساسية» (Khalid, 15 Dec 2026): milk, butter, cream, eggs … stay in stock with a price per unit for the profit,
-- but never run out: no amount taken out by orders, no low warning, no restock.
ALTER TABLE materials ADD COLUMN basic INTEGER NOT NULL DEFAULT 0;
