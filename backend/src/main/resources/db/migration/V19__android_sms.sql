-- NULL distinguishes all historical and simulated jobs from Android SIM submissions.
ALTER TABLE dairy_notice
    ADD COLUMN android_sim TINYINT NULL,
    ADD CONSTRAINT chk_android_sim CHECK (android_sim IS NULL OR android_sim BETWEEN 1 AND 3),
    ADD INDEX android_dispatch (android_sim, status, next_attempt_at);
