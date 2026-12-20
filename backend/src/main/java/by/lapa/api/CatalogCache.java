package by.lapa.api;

import static by.lapa.api.ApiModels.PetView;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
class CatalogCache {
    // One JVM per file-backed H2. Old generations expire even if Redis goes offline.
    private final String prefix = "lapa:catalog:" + UUID.randomUUID() + ":";
    private final AtomicLong generation = new AtomicLong();
    private final StringRedisTemplate redis;
    private final ObjectMapper json;
    private final boolean enabled;
    private volatile long retryAt;

    CatalogCache(StringRedisTemplate redis, ObjectMapper json, @Value("${app.catalog-cache}") boolean enabled) {
        this.redis = redis;
        this.json = json;
        this.enabled = enabled;
    }

    void changed() {
        if (!enabled) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { generation.incrementAndGet(); }
        });
    }

    List<PetView> read(Supplier<List<PetView>> database) {
        if (!enabled || System.currentTimeMillis() < retryAt) return database.get();
        String key = prefix + generation.get();
        try {
            String data = redis.opsForValue().get(key);
            if (data != null) return json.readValue(data, new TypeReference<List<PetView>>() {});
        } catch (Exception unavailable) {
            pause(unavailable);
            return database.get();
        }
        List<PetView> rows = database.get();
        try {
            redis.opsForValue().set(key, json.writeValueAsString(rows), Duration.ofMinutes(10));
        } catch (Exception unavailable) {
            pause(unavailable);
        }
        return rows;
    }

    private void pause(Exception failure) {
        retryAt = System.currentTimeMillis() + 15000;
        LoggerFactory.getLogger(CatalogCache.class).warn("Redis unavailable ({}), reading H2 for 15s",
                failure.getClass().getSimpleName());
    }
}
