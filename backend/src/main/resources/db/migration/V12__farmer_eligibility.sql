-- Dates are centre-local. A farmer is eligible again on the reactivation day.
CREATE TABLE dairy_farmer_pause (
    farmer_id BIGINT NOT NULL,
    start_day DATE NOT NULL,
    end_day DATE,
    PRIMARY KEY (farmer_id, start_day),
    FOREIGN KEY (farmer_id) REFERENCES dairy_farmer(id),
    CHECK (end_day IS NULL OR end_day >= start_day)
) ENGINE=InnoDB;

INSERT INTO dairy_farmer_pause (farmer_id, start_day)
SELECT id, DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)
FROM dairy_farmer WHERE active = FALSE;

CREATE INDEX idx_entry_kind_time ON dairy_entry (kind, occurred_at);
CREATE INDEX idx_chart_effective ON dairy_chart (milk_type, effective_at, id);
