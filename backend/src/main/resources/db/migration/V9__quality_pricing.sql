-- Existing rows keep their exact-match prices. A formula stores one base row per chart.
ALTER TABLE dairy_rate
    ADD COLUMN fat_step DECIMAL(8,2),
    ADD COLUMN snf_step DECIMAL(8,2),
    ADD CONSTRAINT quality_steps CHECK (
        (fat_step IS NULL AND snf_step IS NULL) OR
        (fat_step IS NOT NULL AND snf_step IS NOT NULL AND fat_step >= 0 AND snf_step >= 0)
    );
