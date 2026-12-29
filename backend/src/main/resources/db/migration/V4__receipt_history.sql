ALTER TABLE dairy_entry ADD COLUMN farmer_name VARCHAR(100);
UPDATE dairy_entry e JOIN dairy_farmer f ON f.id=e.farmer_id SET e.farmer_name=f.name;
ALTER TABLE dairy_entry MODIFY farmer_name VARCHAR(100) NOT NULL;

ALTER TABLE dairy_notice
    ADD COLUMN queued_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    ADD COLUMN next_attempt_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    ADD COLUMN processed_at DATETIME(6),
    ADD COLUMN provider_reference VARCHAR(80),
    ADD COLUMN failure_reason VARCHAR(180),
    ADD INDEX notice_dispatch (status, next_attempt_at);
