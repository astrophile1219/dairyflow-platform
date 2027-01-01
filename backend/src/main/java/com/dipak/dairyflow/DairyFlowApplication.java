package com.dipak.dairyflow;

import java.sql.SQLException;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.env.Environment;

@SpringBootApplication
public class DairyFlowApplication {
    public static void main(String[] args) {
        var app = new SpringApplication(DairyFlowApplication.class);
        app.addInitializers(context -> {
            Environment env = context.getEnvironment();
            String url = env.getProperty("spring.datasource.url", "");
            String target = url.split("\\?", 2)[0];
            if (!target.matches("jdbc:mysql://[^/@\\s]+/[^/\\s]+")
                    || env.getProperty("spring.datasource.username", "").isBlank()
                    || env.getProperty("spring.datasource.password", "").isBlank()) {
                throw new IllegalStateException(
                        "DairyFlow requires MySQL. Set DB_URL (jdbc:mysql://host:port/database), "
                                + "DB_USERNAME and DB_PASSWORD for the backend. Create the database before starting.");
            }
            // Only the server and schema are diagnostic information. Never print JDBC
            // options.
            System.out.println("DairyFlow MySQL destination: " + target);
        });
        try {
            app.run(args);
        } catch (RuntimeException failure) {
            for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql) {
                    System.err.println("DairyFlow could not initialize MySQL (SQL state " + sql.getSQLState()
                            + "). Check the destination above, MySQL service, database, DB_USERNAME, DB_PASSWORD "
                            + "and migration privileges. No fallback database was used.");
                    break;
                }
            }
            throw failure;
        }
    }
}
