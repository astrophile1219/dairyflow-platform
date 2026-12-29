CREATE TABLE dairy_farmer (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    mobile VARCHAR(15) NOT NULL UNIQUE,
    village VARCHAR(100) NOT NULL,
    milk_type VARCHAR(10) NOT NULL,
    language VARCHAR(8) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    registered_on DATE NOT NULL
);

CREATE TABLE dairy_chart (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    milk_type VARCHAR(10) NOT NULL,
    shift_name VARCHAR(10) NOT NULL,
    effective_at DATETIME NOT NULL,
    approved_by VARCHAR(255) NOT NULL,
    UNIQUE (milk_type, shift_name, effective_at)
);

CREATE TABLE dairy_rate (
    chart_id BIGINT NOT NULL,
    fat DECIMAL(4,2) NOT NULL,
    snf DECIMAL(4,2) NOT NULL,
    price DECIMAL(8,2) NOT NULL,
    PRIMARY KEY (chart_id, fat, snf),
    FOREIGN KEY (chart_id) REFERENCES dairy_chart(id)
);

CREATE TABLE dairy_entry (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_key CHAR(36) NOT NULL UNIQUE,
    farmer_id BIGINT NOT NULL,
    kind VARCHAR(12) NOT NULL,
    occurred_at DATETIME NOT NULL,
    milk_type VARCHAR(10),
    shift_name VARCHAR(10),
    litres DECIMAL(9,3),
    fat DECIMAL(4,2),
    snf DECIMAL(4,2),
    chart_id BIGINT,
    price DECIMAL(8,2),
    amount DECIMAL(14,2) NOT NULL,
    balance_after DECIMAL(14,2) NOT NULL,
    operator_email VARCHAR(255) NOT NULL,
    note VARCHAR(250) NOT NULL,
    FOREIGN KEY (farmer_id) REFERENCES dairy_farmer(id),
    FOREIGN KEY (chart_id) REFERENCES dairy_chart(id),
    INDEX (farmer_id, id),
    INDEX (occurred_at)
);

CREATE TABLE dairy_notice (
    entry_id BIGINT PRIMARY KEY,
    channel VARCHAR(12) NOT NULL,
    language VARCHAR(8) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    status VARCHAR(12) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    FOREIGN KEY (entry_id) REFERENCES dairy_entry(id)
);
