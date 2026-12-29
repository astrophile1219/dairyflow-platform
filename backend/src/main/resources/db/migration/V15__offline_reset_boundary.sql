-- Only an explicit centre data reset advances this marker. Preserve all existing queues on upgrade.
ALTER TABLE dairy_settings ADD COLUMN cleared_through_farmer_id BIGINT NOT NULL DEFAULT 0;
