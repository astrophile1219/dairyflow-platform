-- Keep each gateway's credentials encrypted separately, even while inactive.
ALTER TABLE dairy_sms_gateway
    ADD COLUMN local_route VARCHAR(40),
    ADD COLUMN local_config TEXT;

ALTER TABLE dairy_notice
    ADD COLUMN submission_id CHAR(36),
    ADD COLUMN auto_retry BOOLEAN NOT NULL DEFAULT FALSE,
    ADD INDEX sms_due (live_sms, status, next_attempt_at);

CREATE TABLE dairy_sms_event (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    entry_id BIGINT NOT NULL,
    attempt INT NOT NULL,
    status VARCHAR(12) NOT NULL,
    gateway VARCHAR(12) NOT NULL,
    sim TINYINT,
    detail VARCHAR(180),
    recorded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (entry_id) REFERENCES dairy_notice(entry_id),
    INDEX receipt_events (entry_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Pre-upgrade attempts have only a count and last known outcome. No invented events.
INSERT INTO dairy_sms_event (entry_id, attempt, status, gateway, sim, detail, recorded_at)
SELECT entry_id, attempts, status,
       CASE WHEN NOT live_sms THEN 'Historical' WHEN sms_route='local' THEN 'Local' ELSE 'Cloud' END,
       android_sim, 'Last known state before upgrade', COALESCE(processed_at,queued_at)
FROM dairy_notice WHERE channel='SMS';

UPDATE dairy_notice SET auto_retry=TRUE
WHERE live_sms AND android_sim IS NOT NULL AND status IN ('Queued','Retrying','Sending','Accepted','Sent','Unknown');
