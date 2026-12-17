# Migrations

Files run in name order with `wrangler d1 migrations apply`. D1 remembers each file it has applied by its **name**,
so a file that has already run on the live database (`vofa-db`) must never be renamed, renumbered or edited:
D1 would run it a second time and fail (columns that already exist), or skip a change.

## Known quirk: two files numbered 0014

`0014_pack.sql` and `0014_review_round.sql` were added by two chats on the same day (15 Dec 2026). Both have run on
the live and test databases, in that name order, and they touch different columns, so this is harmless.
They stay as they are (A17, 17 Dec 2026: noted here instead of renumbering).

## Adding a migration

- Take the next free number (after `0016_track_limits_backon.sql`, the next is `0017`). Check this folder on `main`
  first, since another chat may have added one.
- One change set per file, with a short comment saying why and when (who asked, the date).
- Only add: `ALTER TABLE … ADD COLUMN`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`. No drops.
- Apply to the test database first (`npx wrangler d1 migrations apply vofa-db-test --remote --env test`), then live.
  The app's 5-minute check pushes «قاعدة البيانات ناقصها تحديث» to Khalid if the live app has a migration the
  database doesn't.

## Columns that are no longer used

- `materials.basic` (0015): the «basics cost» idea was cancelled on 15 Dec 2026 (no basics cost). The column stays
  (no drops) and `src/inventory.js` still reads it; it is 0 for every material entered since.
