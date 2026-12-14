-- «أرسل معلومات البنك» (Khalid, 14 Dec 2026): remembers that the bank message was opened for this order.
ALTER TABLE orders ADD COLUMN bank_sent INTEGER NOT NULL DEFAULT 0;
