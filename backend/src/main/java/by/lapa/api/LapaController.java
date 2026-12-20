package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Tag(name = "pet my pet")
class LapaController {
    private final Auth auth;
    private final PetService catalog;
    private final LedgerService ledger;
    private final PetRepository pets;

    LapaController(PetService catalog, LedgerService ledger, PetRepository pets, Auth auth) {
        this.auth = auth;
        this.catalog = catalog;
        this.ledger = ledger;
        this.pets = pets;
    }

    @GetMapping("/health")
    @Operation(summary = "Проверка доступности сервера и БД")
    public Map<String, Object> health() {
        return Map.of("status", "UP", "paymentMode", "SIMULATED", "petCount", pets.count());
    }

    @GetMapping("/pets")
    @Operation(summary = "Каталог", description = "budget в BYN выбирает только те сборы, которые можно закрыть этой суммой.")
    public List<PetView> list(@RequestParam(required = false) @Size(max = 150) String q,
                              @RequestParam(required = false) Species species,
                              @RequestParam(required = false) @Size(max = 100) String city,
                              @RequestParam(required = false) Status status,
                              @RequestParam(required = false) @Positive @Digits(integer = 10, fraction = 2) BigDecimal budget) {
        return catalog.search(q, species, city, status, budget);
    }

    @GetMapping("/pets/{id}")
    @Operation(summary = "Карточка питомца")
    public PetView pet(@PathVariable @Positive long id) {
        return catalog.get(id);
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @PostMapping("/pets")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Добавить питомца")
    public PetView create(@Valid @RequestBody CreatePet request) {
        return catalog.create(request, auth.admin().id());
    }

    @PostMapping("/pets/{id}/interest")
    @Operation(summary = "Отметить интерес «Забрать в семью»")
    public ResponseEntity<InterestView> interest(@PathVariable @Positive long id,
            @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return response(ledger.markInterest(id, key));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @PostMapping("/donations")
    @Operation(summary = "Сделать тестовый взнос без списания денег")
    public ResponseEntity<DonationView> donate(@Valid @RequestBody CreateDonation request,
            @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return response(ledger.donate(request, key, auth.current().id()));
    }

    @GetMapping("/donations")
    @Operation(summary = "История взносов")
    public List<DonationView> donations(@RequestParam(required = false) @Positive Long petId) {
        return ledger.donationHistory(petId);
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @PostMapping("/expenses")
    @Operation(summary = "Записать расход в пределах баланса питомца")
    public ResponseEntity<ExpenseView> spend(@Valid @RequestBody CreateExpense request,
            @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        auth.admin();
        return response(ledger.spend(request, key));
    }

    @GetMapping("/expenses")
    @Operation(summary = "История расходов")
    public List<ExpenseView> expenses(@RequestParam(required = false) @Positive Long petId) {
        return ledger.expenseHistory(petId);
    }

    @GetMapping({"/stats", "/report"})
    @Operation(summary = "Сводка по всем питомцам и расходы")
    public Report report() {
        return ledger.report();
    }

    private static <T> ResponseEntity<T> response(LedgerService.Result<T> result) {
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.value());
    }
}
