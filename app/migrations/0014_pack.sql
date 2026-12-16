-- Packaging materials (Khalid, 15 Dec 2026): a box, a bag, a ribbon … are counted apart from the ingredients,
-- added after the ingredients' total in a recipe's cost. A half kilo keeps its own packaging (its ingredients are half the kilo's).
ALTER TABLE materials ADD COLUMN pack INTEGER NOT NULL DEFAULT 0;
