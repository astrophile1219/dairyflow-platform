package com.dipak.dairyflow.repository;

import com.dipak.dairyflow.dto.response.StatementTotals;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Transactional(readOnly = true)
public class HistoryRepository {
    private final NamedParameterJdbcTemplate db;
    private static final int PAGE_SIZE = 20;
    private static final Map<String,String> ORDER = Map.of(
        "Newest", "e.occurred_at DESC, e.id DESC",
        "Oldest", "e.occurred_at, e.id",
        "Farmer", "e.farmer_name, e.id DESC",
        "Quantity", "e.litres DESC, e.id DESC",
        "Amount", "e.amount DESC, e.id DESC"
    );

    public HistoryRepository(NamedParameterJdbcTemplate db) {
        this.db = db;
    }

    public Map<String, Object> collections(Long farmer, LocalDate from, LocalDate to, String milk,
            String shift, String search, String sort, int page) {
        if (page < 1 || search.length() > 120 || !ORDER.containsKey(sort)
            || !List.of("Cow", "Buffalo", "Both").contains(milk)
            || !List.of("", "Morning", "Evening").contains(shift)
            || (farmer != null && farmer < 1)
            || invalidRange(from, to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid collection filters.");
        }
        var args = new MapSqlParameterSource();
        String tables = """
            FROM dairy_entry e JOIN dairy_farmer f ON f.id=e.farmer_id
            LEFT JOIN dairy_entry rev ON rev.reverses_id=e.id
            """;
        String source = " WHERE e.kind='Collection'";
        if (farmer != null) {
            source += " AND e.farmer_id=:farmer";
            args.addValue("farmer", farmer);
        }
        if (from != null) {
            source += " AND e.occurred_at>=:start";
            args.addValue("start", from);
        }
        if (to != null) {
            source += " AND e.occurred_at<:end";
            args.addValue("end", to.plusDays(1));
        }
        if (!milk.equals("Both")) {
            source += " AND e.milk_type=:milk";
            args.addValue("milk", milk);
        }
        if (!shift.isEmpty()) {
            source += " AND e.shift_name=:shift";
            args.addValue("shift", shift);
        }
        if (!search.isBlank()) {
            source += """
                 AND (LOCATE(:q, f.farmer_code)>0 OR LOCATE(:q, f.name)>0 OR LOCATE(:q,e.farmer_name)>0
                    OR LOCATE(:q,CONCAT('DF-', LPAD(e.id,GREATEST(5,CHAR_LENGTH(e.id)),'0')))>0)
                """;
            args.addValue("q", search.strip());
        }
        var totals = db.queryForList("""
            SELECT e.milk_type, COUNT(*) AS records, COUNT(rev.id) AS reversed,
                SUM(IF(rev.id IS NULL,e.litres,0)) AS litres,
                SUM(IF(rev.id IS NULL,e.amount,0)) AS amount,
                SUM(IF(rev.id IS NULL,e.fat*e.litres,0)) AS fat_volume,
                SUM(IF(rev.id IS NULL,e.snf*e.litres,0)) AS snf_volume
            """ + tables + source + " GROUP BY e.milk_type", args);
        long count = totals.stream().mapToLong(r -> ((Number)r.get("records")).longValue()).sum();
        long current = Math.min(page, Math.max(1, (count + PAGE_SIZE - 1) / PAGE_SIZE));
        args.addValue("offset", (current - 1) * PAGE_SIZE).addValue("size", PAGE_SIZE);
        var rows = db.queryForList("""
            SELECT e.id, e.occurred_at, e.farmer_id, e.farmer_name AS name, f.farmer_code,
                e.shift_name, e.milk_type, e.litres, e.weight_kg, e.fat, e.snf, e.price, e.amount, e.note,
                e.balance_after, rev.id AS reversed_by, n.channel, n.status, n.message, n.failure_reason
            """ + tables + " LEFT JOIN dairy_notice n ON n.entry_id=e.id " + source
            + " ORDER BY " + ORDER.get(sort) + " LIMIT :size OFFSET :offset", args);
        return Map.of("rows", rows, "totals", totals, "count", count, "page", current, "size", PAGE_SIZE);
    }

    private static boolean invalidRange(LocalDate from, LocalDate to) {
        return (from != null && (from.getYear() < 1000 || from.getYear() > 9998))
            || (to != null && (to.getYear() < 1000 || to.getYear() > 9998))
            || (from != null && to != null && from.isAfter(to));
    }

    // Fetch one consistent snapshot, independent of workspace scope and log pagination.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<String, Object> statement(long id, LocalDate from, LocalDate to) {
        if (invalidRange(from, to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid date range.");
        }
        var args = new MapSqlParameterSource("id", id);
        var farmers = db.queryForList("""
            SELECT f.id, f.farmer_code, f.name, f.mobile, f.village, f.address, f.milk_type, f.language,
                   f.active, CAST(f.registered_on AS CHAR) AS registered_on
            FROM dairy_farmer f WHERE f.id=:id AND f.deleted_at IS NULL
            """, args);
        if (farmers.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Farmer unavailable.");
        }

        BigDecimal opening = BigDecimal.ZERO;
        String range = "";
        if (from != null) {
            args.addValue("start", from);
            opening = db.queryForObject("""
                SELECT COALESCE(SUM(amount),0) FROM dairy_entry
                WHERE farmer_id=:id AND occurred_at<:start
                """, args, BigDecimal.class);
            range += " AND e.occurred_at>=:start";
        }
        if (to != null) {
            args.addValue("end", to.plusDays(1));
            range += " AND e.occurred_at<:end";
        }
        // Pair reversals within the statement. A later reversal cannot rewrite an earlier statement.
        var rows = db.queryForList("""
            SELECT e.id, e.farmer_id, e.kind, e.occurred_at, e.shift_name, e.milk_type, e.litres,
                   e.weight_kg, e.fat, e.snf, e.price, e.amount, e.note, e.chart_id, e.reverses_id
            FROM dairy_entry e WHERE e.farmer_id=:id
            """ + range + " ORDER BY e.occurred_at, e.id", args);
        return Map.of("farmer", farmers.getFirst(), "entries", rows,
                "totals", StatementTotals.calculate(opening, rows));
    }

    public Map<String, Object> farmer(long id) {
        var args = Map.of("id", id);
        if (id < 1 || db.queryForObject("SELECT COUNT(*) FROM dairy_farmer WHERE id=:id AND deleted_at IS NULL",
                args, Integer.class) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Farmer unavailable.");
        }
        return Map.of(
            "deliveries", db.queryForList("""
                SELECT CAST(DATE(e.occurred_at) AS CHAR) AS occurred_at, e.farmer_id,
                    e.milk_type, e.shift_name, COUNT(*) AS deliveries, SUM(e.litres) AS litres,
                    SUM(e.amount) AS amount, SUM(e.litres*e.fat) AS fat_volume, SUM(e.litres*e.snf) AS snf_volume
                FROM dairy_entry e LEFT JOIN dairy_entry rev ON rev.reverses_id=e.id
                WHERE e.farmer_id=:id AND e.kind='Collection' AND rev.id IS NULL
                GROUP BY CAST(DATE(e.occurred_at) AS CHAR),e.farmer_id,e.milk_type,e.shift_name
                ORDER BY occurred_at DESC
                """, args),
            "ledger", db.queryForList("""
                SELECT e.id, e.occurred_at, e.kind, e.amount, e.note, e.balance_after,
                    e.reverses_id, rev.id AS reversed_by
                FROM dairy_entry e LEFT JOIN dairy_entry rev ON rev.reverses_id=e.id
                WHERE e.farmer_id=:id AND e.kind<>'Collection' ORDER BY e.occurred_at DESC,e.id DESC
                """, args),
            "months", db.queryForList("""
                SELECT DATE_FORMAT(occurred_at,'%Y-%m') AS period, SUM(amount) AS change_amount
                FROM dairy_entry WHERE farmer_id=:id GROUP BY DATE_FORMAT(occurred_at,'%Y-%m') ORDER BY period
                """, args),
            "pauses", db.queryForList("""
                SELECT farmer_id, CAST(start_day AS CHAR) AS start_day, CAST(end_day AS CHAR) AS end_day
                FROM dairy_farmer_pause WHERE farmer_id=:id
                """, args),
            "types", db.queryForList("""
                SELECT farmer_id, CAST(until_day AS CHAR) AS until_day, milk_type
                FROM dairy_farmer_type_history WHERE farmer_id=:id ORDER BY until_day
                """, args)
        );
    }
}
