-- Retain original draft records. Prefer the latest scheduled draft for each milk type.
INSERT INTO dairy_chart_draft (milk_type, shift_name, revision, csv_values, edited_by, effective_at)
SELECT milk_type, 'Both', revision, csv_values, edited_by, effective_at
FROM (
    SELECT d.*, ROW_NUMBER() OVER (
        PARTITION BY milk_type
        ORDER BY effective_at DESC, revision DESC, shift_name DESC
    ) AS position_in_type
    FROM dairy_chart_draft d
    WHERE shift_name IN ('Morning','Evening')
) ranked
WHERE position_in_type = 1;
