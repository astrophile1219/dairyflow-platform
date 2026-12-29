CREATE TABLE dairy_sms_gateway (
    id INT PRIMARY KEY,
    mode VARCHAR(12) NOT NULL,
    revision BIGINT NOT NULL DEFAULT 0,
    cloud_route CHAR(36),
    cloud_config TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO dairy_sms_gateway (id, mode) VALUES (1, 'local');

ALTER TABLE dairy_notice
    ADD COLUMN sms_route VARCHAR(40) NOT NULL DEFAULT 'local',
    ADD COLUMN check_after DATETIME(6),
    ADD INDEX sms_tracking (sms_route, status, check_after);
