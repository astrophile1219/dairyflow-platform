ALTER TABLE tbl_users ADD COLUMN mobile VARCHAR(16);

-- Historical notices are never eligible for the live SMS worker.
ALTER TABLE dairy_notice
    ADD COLUMN sender_mobile VARCHAR(16),
    ADD COLUMN recipient_mobile VARCHAR(15),
    ADD COLUMN requested_channel VARCHAR(12),
    ADD COLUMN live_sms BOOLEAN NOT NULL DEFAULT FALSE;
