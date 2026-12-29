-- A deleted profile keeps its original number for history. MySQL allows multiple
-- NULLs in a unique index. An inactive profile still owns its number.
ALTER TABLE dairy_farmer
    DROP INDEX mobile,
    ADD COLUMN registered_mobile VARCHAR(15)
        GENERATED ALWAYS AS (IF(deleted_at IS NULL, mobile, NULL)) VIRTUAL,
    ADD UNIQUE INDEX uq_registered_mobile (registered_mobile);
