-- Historical and volume-only collections have no measured weight.
ALTER TABLE dairy_entry
    ADD COLUMN weight_kg DECIMAL(9,3) NULL,
    ADD CONSTRAINT chk_collection_weight CHECK (weight_kg IS NULL OR (kind='Collection' AND weight_kg>0));
