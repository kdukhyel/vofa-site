-- Publishing through Windsor.ai (Khalid, 14 Dec 2026): a Claude scheduled task publishes due posts at fixed times
-- and writes the Instagram media id here; the app's cron then records the post (statuses 'windsor' while it
-- runs, 'posted' when done, 'held' when a picture row would not line up).
ALTER TABLE schedule ADD COLUMN ext_media_id TEXT;
