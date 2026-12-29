-- Keep browser outboxes isolated even when two databases use the same staff email.
ALTER TABLE dairy_settings ADD COLUMN storage_id CHAR(36);
UPDATE dairy_settings SET storage_id = UUID() WHERE storage_id IS NULL;
ALTER TABLE dairy_settings MODIFY COLUMN storage_id CHAR(36) NOT NULL;
