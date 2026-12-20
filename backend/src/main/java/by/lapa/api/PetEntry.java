package by.lapa.api;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

@MappedSuperclass
abstract class PetEntry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pet_id", nullable = false, updatable = false)
    Pet pet;
    @Column(name = "request_key", length = 100, updatable = false)
    String requestKey;
    @Column(nullable = false, updatable = false)
    Instant createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);

    // Reading the foreign key does not require fetching every associated pet.
    @Column(name = "pet_id", nullable = false, insertable = false, updatable = false)
    Long petId;

    protected PetEntry() {}

    PetEntry(Pet pet, String requestKey) {
        this.pet = pet;
        this.petId = pet.id;
        this.requestKey = requestKey;
    }
}
