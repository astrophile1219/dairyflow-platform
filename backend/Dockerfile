FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B dependency:go-offline
COPY src src
RUN ./mvnw -B package

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /build/target/dairyflow-0.0.1-SNAPSHOT.jar dairyflow.jar
USER 10001
ENTRYPOINT ["java","-jar","dairyflow.jar"]
