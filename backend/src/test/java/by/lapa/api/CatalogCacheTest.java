package by.lapa.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.*;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class CatalogCacheTest {
    @Test
    @SuppressWarnings("unchecked")
    void cacheSurvivesRollbackButNotCommit() {
        var redis = mock(StringRedisTemplate.class);
        ValueOperations<String,String> ops = mock(ValueOperations.class);
        var data = new HashMap<String,String>();
        when(redis.opsForValue()).thenReturn(ops);
        when(ops.get(anyString())).thenAnswer(i -> data.get(i.getArgument(0, String.class)));
        doAnswer(i -> {
            data.put(i.getArgument(0), i.getArgument(1));
            return null;
        }).when(ops).set(anyString(), anyString(), any(Duration.class));
        var cache = new CatalogCache(redis, new ObjectMapper(), true);
        var reads = new AtomicInteger();
        java.util.function.Supplier<List<ApiModels.PetView>> db = () -> {
            reads.incrementAndGet();
            return List.of();
        };
        cache.read(db);
        cache.read(db);
        assertEquals(1, reads.get());
        for (boolean commit : new boolean[]{false, true}) {
            TransactionSynchronizationManager.initSynchronization();
            try {
                cache.changed();
                cache.read(db);
                assertEquals(1, reads.get());
                if (commit) TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCommit());
            } finally {
                TransactionSynchronizationManager.clearSynchronization();
            }
            cache.read(db);
            assertEquals(commit ? 2 : 1, reads.get());
        }
    }
}
