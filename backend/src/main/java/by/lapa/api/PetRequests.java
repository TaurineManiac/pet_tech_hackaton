package by.lapa.api;

import static by.lapa.api.ApiModels.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.*;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Entity
@Table(name="pet_requests")
class PetRequest {
    enum State { PENDING, APPROVED, REJECTED }
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    Long id;
    @ManyToOne(optional=false)
    Account applicant;
    @Column(nullable=false, length=20000)
    String payload;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    State state = State.PENDING;
    Long petId;
    Instant submittedAt = Instant.now();
    Instant reviewedAt;
}

interface Requests extends JpaRepository<PetRequest, Long> {
    List<PetRequest> findByApplicantIdOrderByIdDesc(long applicantId);
    List<PetRequest> findByStateOrderByIdAsc(PetRequest.State state);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PetRequest r where r.id = :id")
    Optional<PetRequest> lockById(long id);
}

@io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
@RestController
@RequestMapping("/api")
@Transactional(readOnly=true)
class PetRequests {
    record View(long id, String applicant, CreatePet pet, PetRequest.State state, Long petId,
                Instant submittedAt, Instant reviewedAt) {}

    private final Requests requests;
    private final Accounts accounts;
    private final Auth auth;
    private final PetService catalog;
    private final ObjectMapper json;

    PetRequests(Requests requests, Accounts accounts, Auth auth, PetService catalog, ObjectMapper json) {
        this.requests = requests;
        this.accounts = accounts;
        this.auth = auth;
        this.catalog = catalog;
        this.json = json;
    }

    private View view(PetRequest r) {
        try {
            return new View(r.id, r.applicant.login, json.readValue(r.payload, CreatePet.class),
                    r.state, r.petId, r.submittedAt, r.reviewedAt);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot read pet request", e);
        }
    }

    @PostMapping("/pet-requests") @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public View submit(@Valid @RequestBody CreatePet input) throws JsonProcessingException {
        Auth.Actor actor = auth.current();
        if (actor.admin()) throw Auth.forbidden("USE_DIRECT_CREATE", "Администратор публикует через /api/pets.");
        Inputs.required("name", input.name());
        Inputs.required("description", input.description());
        Inputs.required("shelter", input.shelter());
        Inputs.httpsLink("photoUrl", input.photoUrl());
        PetRequest r = new PetRequest();
        r.applicant = accounts.findById(actor.id()).orElseThrow();
        r.payload = json.writeValueAsString(input);
        return view(requests.save(r));
    }

    @GetMapping("/pet-requests/mine")
    public List<View> mine() {
        return requests.findByApplicantIdOrderByIdDesc(auth.current().id()).stream().map(this::view).toList();
    }

    @GetMapping("/admin/pet-requests")
    public List<View> pending() {
        auth.admin();
        return requests.findByStateOrderByIdAsc(PetRequest.State.PENDING).stream().map(this::view).toList();
    }

    @PostMapping("/admin/pet-requests/{id}/approve")
    @Transactional
    public View approve(@PathVariable long id) { return decide(id, true); }

    @PostMapping("/admin/pet-requests/{id}/reject")
    @Transactional
    public View reject(@PathVariable long id) { return decide(id, false); }

    private View decide(long id, boolean approve) {
        auth.admin();
        PetRequest r = requests.lockById(id).orElseThrow(() -> new ApiProblem(
                HttpStatus.NOT_FOUND, "REQUEST_NOT_FOUND", "Заявка не найдена.", Map.of()));
        if (r.state != PetRequest.State.PENDING)
            throw ApiProblem.conflict("ALREADY_REVIEWED", "Заявка уже рассмотрена.");
        if (approve) r.petId = catalog.create(view(r).pet(), r.applicant.id).id();
        r.state = approve ? PetRequest.State.APPROVED : PetRequest.State.REJECTED;
        r.reviewedAt = Instant.now();
        return view(r);
    }
}
