ALTER TABLE dairy_entry
    ADD COLUMN reverses_id BIGINT UNIQUE,
    ADD FOREIGN KEY (reverses_id) REFERENCES dairy_entry(id);
ALTER TABLE dairy_farmer ADD COLUMN receipt_consent BOOLEAN NOT NULL DEFAULT FALSE;
