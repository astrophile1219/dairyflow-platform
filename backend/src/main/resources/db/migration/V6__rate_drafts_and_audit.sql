CREATE TABLE dairy_chart_draft (
    milk_type VARCHAR(10) NOT NULL,
    shift_name VARCHAR(10) NOT NULL,
    revision BIGINT NOT NULL,
    csv_values MEDIUMTEXT NOT NULL,
    edited_by VARCHAR(255) NOT NULL,
    PRIMARY KEY (milk_type,shift_name)
);

CREATE TABLE dairy_audit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    recorded_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP(6) NOT NULL,
    actor VARCHAR(255) NOT NULL,
    operation VARCHAR(40) NOT NULL,
    reference_id BIGINT NOT NULL
);
