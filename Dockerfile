# syntax=docker/dockerfile:1
# Build platform-independent assets and bytecode on the builder host.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS client
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm test && npm run build

FROM --platform=$BUILDPLATFORM maven:3.9.11-eclipse-temurin-21 AS server
WORKDIR /src/backend
COPY backend/pom.xml ./
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -DskipTests compile
COPY backend/src/main/ src/main/
COPY --from=client /src/frontend/dist/ /src/frontend/dist/
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -Pweb -DskipTests package

FROM eclipse-temurin:21-jre-jammy AS runtime
WORKDIR /app
RUN mkdir -p /app/data && chown 10001:10001 /app/data && chmod 700 /app/data
COPY --from=server /src/backend/target/lapa-api.jar /app/pet-my-pet.jar
ENV APP_BIND=0.0.0.0 PORT=8080 DB_PATH=/app/data/pet-my-pet
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --start-period=30s --interval=10s --timeout=5s --retries=4 \
  CMD ["bash","-ec","exec 3<>/dev/tcp/127.0.0.1/8080; printf 'GET /api/health HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3; grep -q 'HTTP/1.1 200' <&3"]
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70.0","-jar","/app/pet-my-pet.jar"]
