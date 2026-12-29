-- Strip only the old generated prefix once. Keep any remaining leading
-- zeros and the internal IDs used by the journal and offline queue.
UPDATE dairy_farmer
SET farmer_code = SUBSTRING(farmer_code, 3)
WHERE farmer_code REGEXP '^F0[0-9]{2,12}$';
