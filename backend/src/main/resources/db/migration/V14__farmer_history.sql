ALTER TABLE dairy_farmer ADD COLUMN address VARCHAR(250) NULL;

-- On a change, retain yesterday's registration. The current value remains on dairy_farmer.
CREATE TABLE dairy_farmer_type_history (
    farmer_id BIGINT NOT NULL,
    until_day DATE NOT NULL,
    milk_type VARCHAR(10) NOT NULL,
    PRIMARY KEY (farmer_id, until_day),
    FOREIGN KEY (farmer_id) REFERENCES dairy_farmer(id),
    CHECK (milk_type IN ('Cow','Buffalo','Both'))
) ENGINE=InnoDB;

CREATE INDEX idx_entry_farmer_kind_time ON dairy_entry(farmer_id,kind,occurred_at);
