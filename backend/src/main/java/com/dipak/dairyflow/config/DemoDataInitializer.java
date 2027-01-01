package com.dipak.dairyflow.config;

import com.dipak.dairyflow.dto.request.CollectionRequest;
import com.dipak.dairyflow.dto.request.FarmerRequest;
import com.dipak.dairyflow.dto.request.RateChartRequest;
import com.dipak.dairyflow.dto.request.RateRequest;
import com.dipak.dairyflow.service.DairyService;
import com.dipak.dairyflow.service.FarmerService;
import com.dipak.dairyflow.service.RateChartService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
@Profile("demo & !prod")
@ConditionalOnProperty(name = "dairy.seed-demo", havingValue = "true")
public class DemoDataInitializer implements CommandLineRunner {
    private final DairyService dairy;
    private final JdbcTemplate db;

    private final FarmerService farmers;
    private final RateChartService rateCharts;

    @Override
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void run(String... args) {
        if (db.queryForObject("SELECT COUNT(*) FROM dairy_chart", Integer.class) > 0) {
            return;
        }
        LocalDate today = LocalDate.now(DairyService.CENTER_ZONE);
        long[] charts = new long[2];
        String[] types = {"Cow", "Buffalo"};
        String[] shifts = {"Morning", "Evening"};
        for (int type = 0; type < 2; type++) {
            var rates = new ArrayList<RateRequest>();
            for (int fat = 0; fat < 4; fat++) {
                for (int snf = 0; snf < 3; snf++) {
                    rates.add(new RateRequest(BigDecimal.valueOf(4 + type * 2 + fat * 0.5),
                        BigDecimal.valueOf(8 + snf * 0.5), BigDecimal.valueOf(34 + type * 16 + fat * 3 + snf)));
                }
            }
            charts[type] = rateCharts.publish(new RateChartRequest(types[type],
                today.minusDays(30).atStartOfDay(), rates), "demo", null);
        }
        String[] names = {"Asha Patil", "Meera Joshi", "Ravi Kulkarni", "Savita Rao", "Kiran Desai", "Uma Naik"};
        String[] villages = {"Nandgaon", "Kagal", "Shirgaon"};
        for (int index = 0; index < names.length; index++) {
            long id = farmers.save(null, new FarmerRequest(names[index], "000000000" + index,
                villages[index % 3], "Both", "en-IN", true, Integer.toString(index + 1), null));
            db.update("UPDATE dairy_farmer SET registered_on=? WHERE id=?", today.minusDays(6), id);
            for (int day = 6; day >= 0; day--) {
                int type = (index + day) % 2;
                int shift = day == 0 ? 0 : (index + day / 2) % 2;
                var at = today.minusDays(day).atTime(shift == 0 ? 6 : 17, index * 5);
                if (at.isAfter(java.time.LocalDateTime.now(DairyService.CENTER_ZONE))) {
                    continue;
                }
                dairy.collect(new CollectionRequest(UUID.randomUUID(), id, at, types[type], shifts[shift],
                    BigDecimal.valueOf(10 + (index * 7 + day * 11) % 23 + 0.5), BigDecimal.valueOf(4.5 + type * 2),
                    BigDecimal.valueOf(8.5), charts[type], "SMS", "Demo collection", "demo", null), "demo");
            }
        }
    }
}
