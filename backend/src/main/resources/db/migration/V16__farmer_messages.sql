-- Reserve each direct send before contacting the provider. No message content or phone numbers.
CREATE TABLE dairy_message_request (
    request_key CHAR(36) PRIMARY KEY,
    farmer_id BIGINT NOT NULL,
    actor VARCHAR(255) NOT NULL,
    channel VARCHAR(10) NOT NULL,
    fingerprint CHAR(64) NOT NULL,
    outcome VARCHAR(16) NOT NULL,
    provider_reference VARCHAR(64),
    requested_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP(6) NOT NULL,
    FOREIGN KEY (farmer_id) REFERENCES dairy_farmer(id),
    INDEX idx_message_farmer (farmer_id, requested_at)
) ENGINE=InnoDB;
