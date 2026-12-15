-- Page-by-page review, Khalid's edited list (15 Dec 2026).
-- A cancelled order (status 'cancelled') keeps its short reason; it is left out of accounts, reports and the Vofa card.
ALTER TABLE orders ADD COLUMN cancel_note TEXT;
-- «غير متوفر حالياً»: the item stays on the site, its add button is off.
ALTER TABLE items ADD COLUMN soldout INTEGER NOT NULL DEFAULT 0;
-- Which pushes each person gets: JSON {"order":1,"post":1,"stock":1,"report":1}; NULL = all.
ALTER TABLE users ADD COLUMN notify TEXT;
-- «تذكير بموعد الاستلام» sent (or skipped) the day before; the message stays off until Khalid approves its wording (remind_on).
ALTER TABLE orders ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0;
