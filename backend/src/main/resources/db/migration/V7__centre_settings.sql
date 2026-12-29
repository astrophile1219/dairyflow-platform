CREATE TABLE dairy_settings (
    id INT PRIMARY KEY,
    centre_name VARCHAR(80) NOT NULL,
    default_channel VARCHAR(12) NOT NULL,
    notifications_enabled BOOLEAN NOT NULL
);
INSERT INTO dairy_settings VALUES (1,'Collection centre','SMS',TRUE);
