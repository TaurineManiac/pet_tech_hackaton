package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class PetService {
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final PetRepository pets;

    private final CatalogCache cache;

    PetService(PetRepository pets, CatalogCache cache) {
        this.cache = cache;
        this.pets = pets;
    }

    @Transactional
    public PetView create(CreatePet input, Long ownerId) {
        Pet pet = new Pet();
        pet.name = Inputs.required("name", input.name());
        pet.species = input.species();
        pet.description = Inputs.required("description", input.description());
        pet.shelter = Inputs.required("shelter", input.shelter());
        pet.ageMonths = input.ageMonths();
        pet.targetAmount = input.targetAmount().setScale(2);
        pet.city = Inputs.clean(input.city());
        pet.breed = Inputs.clean(input.breed());
        pet.gender = input.gender() == null ? Gender.UNKNOWN : input.gender();
        pet.photoUrl = Inputs.httpsLink("photoUrl", input.photoUrl());
        pet.createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        pet.ownerId = ownerId;
        pets.save(pet);
        cache.changed();
        return get(pet.id);
    }

    public PetView get(long id) {
        return pets.totals(id).stream().findFirst().map(PetService::toView)
                .orElseThrow(ApiProblem::petNotFound);
    }

    public List<PetView> all() {
        return pets.totals(null).stream().map(PetService::toView).toList();
    }

    public List<PetView> search(String q, Species species, String city, Status status, BigDecimal budget) {
        String term = Inputs.clean(q);
        String place = Inputs.clean(city);
        return cache.read(this::all).stream()
                .filter(p -> species == null || p.species() == species)
                .filter(p -> status == null || p.status() == status)
                .filter(p -> place == null || place.equalsIgnoreCase(p.city()))
                .filter(p -> term == null || contains(p, term.toLowerCase(Locale.ROOT)))
                .filter(p -> budget == null || (p.status() == Status.ACTIVE
                        && p.remainingAmount().compareTo(budget) <= 0))
                .toList();
    }

    private static boolean contains(PetView pet, String term) {
        return Stream.of(pet.name(), pet.description(), pet.breed(), pet.shelter())
                .filter(Objects::nonNull).anyMatch(s -> s.toLowerCase(Locale.ROOT).contains(term));
    }

    private static PetView toView(PetRepository.PetTotals row) {
        Pet p = row.getPet();
        BigDecimal collected = Objects.requireNonNullElse(row.getCollected(), ZERO);
        BigDecimal spent = Objects.requireNonNullElse(row.getSpent(), ZERO);
        BigDecimal remaining = p.targetAmount.subtract(collected).max(ZERO);
        Status status = remaining.signum() == 0 ? Status.COMPLETED : Status.ACTIVE;
        BigDecimal progress = collected.movePointRight(2).divide(p.targetAmount, 2, RoundingMode.DOWN);
        return new PetView(p.id, p.name, p.species, p.ageMonths, p.description, p.shelter, p.city, p.breed,
                p.gender, Objects.requireNonNullElse(p.photoUrl, "/images/pet-placeholder.svg"),
                status, p.targetAmount, collected, remaining, progress, spent,
                collected.subtract(spent), row.getInterests(), p.createdAt);
    }
}
