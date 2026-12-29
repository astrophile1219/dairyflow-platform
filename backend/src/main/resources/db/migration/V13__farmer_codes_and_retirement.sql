-- Preserve the displayed codes and all existing journal links.
ALTER TABLE dairy_farmer
    ADD COLUMN farmer_code VARCHAR(24) NULL,
    ADD COLUMN deleted_at DATETIME NULL;

UPDATE dairy_farmer
SET farmer_code = CONCAT('F', LPAD(id, GREATEST(3, CHAR_LENGTH(id)), '0'));

ALTER TABLE dairy_farmer
    MODIFY farmer_code VARCHAR(24) NOT NULL,
    ADD CONSTRAINT uq_farmer_code UNIQUE (farmer_code),
    ADD CONSTRAINT chk_deleted_inactive CHECK (deleted_at IS NULL OR active = FALSE);

CREATE INDEX idx_operator_events ON dairy_entry (operator_email, kind, occurred_at);
