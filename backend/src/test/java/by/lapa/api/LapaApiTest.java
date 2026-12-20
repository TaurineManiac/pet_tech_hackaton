package by.lapa.api;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@AutoConfigureMockMvc
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:api_tests;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "app.seed-demo=false",
        "app.allowed-origins=http://localhost:5173"})
@Transactional
class LapaApiTest {
    private static final String ADMIN_PASSWORD = UUID.randomUUID().toString();

    @DynamicPropertySource
    static void adminPassword(DynamicPropertyRegistry registry) {
        registry.add("APP_ADMIN_PASSWORD", () -> ADMIN_PASSWORD);
    }

    @Autowired MockMvc http;
    @Autowired ObjectMapper json;

    private static final String PET = """
        {"name":" Боня ","species":"DOG","ageMonths":0,"description":"Сбор на обследование",
         "shelter":"Друг","targetAmount":50.00,"city":"Минск"}""";

    private String adminToken;
    private String userToken;

    private String token(String action, String login, String password) throws Exception {
        var response = http.perform(post("/api/auth/" + action).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", login, "password", password))))
                .andExpect(status().is2xxSuccessful()).andReturn().getResponse();
        return "Bearer " + json.readTree(response.getContentAsString()).get("token").asText();
    }

    @org.junit.jupiter.api.BeforeEach
    void signIn() throws Exception {
        adminToken = token("login", "admin", ADMIN_PASSWORD);
        userToken = token("register", "user1", UUID.randomUUID().toString());
    }

    @Test
    void webSessionRequiresClientHeaderAndCanBeRevoked() throws Exception {
        String path = "/api/auth/session";
        var response = http.perform(post("/api/auth/login").header("X-Pet-Client", "web")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", "ADMIN", "password", ADMIN_PASSWORD))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.user.admin").value(true))
                .andExpect(header().string("Set-Cookie", allOf(containsString("HttpOnly"),
                        containsString("SameSite=Strict"), containsString("Path=/api"))))
                .andReturn().getResponse();
        var cookie = response.getCookie(Auth.COOKIE);
        http.perform(get(path).cookie(cookie)).andExpect(jsonPath("$.user").value(nullValue()));
        http.perform(get(path).header("X-Pet-Client", "web").cookie(cookie))
                .andExpect(jsonPath("$.user.login").value("admin"));
        http.perform(post("/api/auth/logout").header("X-Pet-Client", "web").cookie(cookie))
                .andExpect(status().isNoContent()).andExpect(cookie().maxAge(Auth.COOKIE, 0));
        http.perform(get("/api/auth/me").header("X-Pet-Client", "web").cookie(cookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void separateDonorsCanReuseTheSameClientKey() throws Exception {
        long id = pet();
        var request = "{\"petId\":" + id + ",\"amount\":5,\"anonymous\":true}";
        String another = token("register", "supporter", UUID.randomUUID().toString());
        for (String auth : new String[]{userToken, another}) {
            for (int result : new int[]{201, 200}) {
                http.perform(post("/api/donations").header("Authorization", auth)
                        .header("Idempotency-Key", "first").contentType(MediaType.APPLICATION_JSON)
                        .content(request)).andExpect(status().is(result));
            }
        }
        http.perform(get("/api/stats")).andExpect(jsonPath("$.totalCollected").value(10));
    }

    @Test
    void moderationAndOwnership() throws Exception {
        http.perform(post("/api/pets").header("Authorization", userToken)
                .contentType(MediaType.APPLICATION_JSON).content(PET)).andExpect(status().isForbidden());
        var created = send("/api/pet-requests", PET).andExpect(status().isCreated())
                .andExpect(jsonPath("$.state").value("PENDING")).andReturn().getResponse();
        long requestId = json.readTree(created.getContentAsString()).get("id").asLong();
        http.perform(get("/api/pets")).andExpect(jsonPath("$").isEmpty());
        String action = "/api/admin/pet-requests/" + requestId + "/approve";
        http.perform(post(action).header("Authorization", userToken)).andExpect(status().isForbidden());
        var accepted = http.perform(post(action).header("Authorization", adminToken))
                .andExpect(status().isOk()).andReturn().getResponse();
        long id = json.readTree(accepted.getContentAsString()).get("petId").asLong();
        http.perform(post(action).header("Authorization", adminToken)).andExpect(status().isConflict());
        donate(id, "1").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("OWN_PET"));
        String anon = "{\"petId\":" + id + ",\"amount\":1,\"anonymous\":true}";
        send("/api/donations", anon).andExpect(status().isForbidden());
        http.perform(post("/api/donations").contentType(MediaType.APPLICATION_JSON).content(anon))
                .andExpect(status().isUnauthorized());
        userToken = token("register", "user2", UUID.randomUUID().toString());
        send("/api/donations", anon).andExpect(status().isCreated()).andExpect(jsonPath("$.donorName").value(nullValue()));
        http.perform(get("/api/pet-requests/mine").header("Authorization", userToken)).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void rejectAndLogout() throws Exception {
        var response = send("/api/pet-requests", PET).andReturn().getResponse();
        long id = json.readTree(response.getContentAsString()).get("id").asLong();
        http.perform(post("/api/admin/pet-requests/" + id + "/reject").header("Authorization", adminToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("REJECTED"));
        http.perform(get("/api/pets")).andExpect(jsonPath("$").isEmpty());
        http.perform(post("/api/auth/logout").header("Authorization", userToken)).andExpect(status().isNoContent());
        http.perform(get("/api/auth/me").header("Authorization", userToken)).andExpect(status().isUnauthorized());
    }

    private ResultActions send(String path, String body) throws Exception {
        return http.perform(post(path).header("Authorization", path.equals("/api/pets") || path.equals("/api/expenses") ? adminToken : userToken).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long pet() throws Exception {
        String data = send("/api/pets", PET).andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Боня"))
                .andExpect(jsonPath("$.ageMonths").value(0))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.photoUrl").value("/images/pet-placeholder.svg"))
                .andExpect(jsonPath("$.progressPercent").value(0))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(data).get("id").asLong();
    }

    private ResultActions donate(long id, String amount) throws Exception {
        return send("/api/donations", """
                {"petId":%d,"amount":%s,"donorName":"Саша"}""".formatted(id, amount));
    }

    private ResultActions expense(long id, String amount, String key) throws Exception {
        return http.perform(post("/api/expenses").header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
                .header("Idempotency-Key", key).content("""
                {"petId":%d,"amount":%s,"title":"Корм","category":"FOOD"}""".formatted(id, amount)));
    }

    @Test
    void emptyCatalogAndReportAreUsable() throws Exception {
        http.perform(get("/api/pets")).andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        http.perform(get("/api/stats")).andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(0)).andExpect(jsonPath("$.expenses").isEmpty());
    }

    @Test
    void noDoubleCountingWhenPetsHaveMultipleEntriesOfEachKind() throws Exception {
        long pet = pet();
        long other = pet();
        donate(pet, "19.90").andExpect(status().isCreated());
        donate(pet, "30.10").andExpect(status().isCreated());
        donate(other, "10.05").andExpect(status().isCreated());
        expense(pet, "1.25", "a").andExpect(status().isCreated());
        expense(pet, "3.75", "b").andExpect(status().isCreated());
        expense(pet, "3.75", "b").andExpect(status().isOk());
        expense(pet, "3.76", "b").andExpect(status().isConflict());
        for (int i = 0; i < 2; i++) {
            http.perform(post("/api/pets/{id}/interest", pet)).andExpect(status().isCreated());
        }
        http.perform(get("/api/pets/{id}", pet)).andExpect(status().isOk())
                .andExpect(jsonPath("$.interestCount").value(2))
                .andExpect(jsonPath("$.collectedAmount").value(50))
                .andExpect(jsonPath("$.spentAmount").value(5))
                .andExpect(jsonPath("$.balance").value(45))
                .andExpect(jsonPath("$.remainingAmount").value(0))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        http.perform(get("/api/report")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCollected").value(60.05))
                .andExpect(jsonPath("$.balance").value(55.05))
                .andExpect(jsonPath("$.completedCount").value(1))
                .andExpect(jsonPath("$.expenses", hasSize(2)));
        http.perform(get("/api/expenses").param("petId", String.valueOf(other)))
                .andExpect(jsonPath("$").isEmpty());
        donate(pet, "0.01").andExpect(status().isConflict());
    }

    @Test
    void searchIncludesOnlyAffordableOpenFundraisers() throws Exception {
        long id = pet();
        donate(id, "40.05").andExpect(status().isCreated());
        http.perform(get("/api/pets").param("q", "БОН").param("species", "DOG")
                .param("city", "минск").param("budget", "9.95").param("status", "ACTIVE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(id));
        http.perform(get("/api/pets?budget=9.94")).andExpect(jsonPath("$").isEmpty());
        http.perform(get("/api/pets?species=CAT")).andExpect(jsonPath("$").isEmpty());
        donate(id, "9.96").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EXCEEDS_TARGET"));
    }

    @Test
    void repeatedAnonymousDonationsAreSafeAndPrivate() throws Exception {
        long pet = pet();
        String body = """
            {"petId":%d,"amount":10,"isAnonymous":true,"donorName":"Не сохранять"}""".formatted(pet);
        for (int expected : new int[]{201, 200}) {
            http.perform(post("/api/donations").header("Authorization", userToken).header("Idempotency-Key", "receipt-1")
                    .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().is(expected)).andExpect(jsonPath("$.anonymous").value(true))
                    .andExpect(jsonPath("$.donorName").value(nullValue()));
        }
        http.perform(post("/api/donations").header("Authorization", userToken).header("Idempotency-Key", "receipt-1")
                .contentType(MediaType.APPLICATION_JSON).content(body.replace(":10,", ":11,")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_CONFLICT"));
        http.perform(get("/api/donations")).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].donorName").value(nullValue()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "9.999", "10000000000.00", "null"})
    void badAmountsAreRejected(String value) throws Exception {
        donate(pet(), value).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.amount").exists());
        http.perform(get("/api/donations")).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void invalidPetAndUnsafePhotoNeverReachTheDatabase() throws Exception {
        for (String data : new String[]{PET.replace("Боня", " "), PET.replace(":0,", ":-1,"),
                PET.replace("DOG","PARROT"), PET.replace("50.00", "0"), PET.replace("Друг",""),
                PET.replace("\"city\"", "\"photoUrl\":\"javascript:bad\",\"city\"")}) {
            send("/api/pets", data).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        http.perform(get("/api/pets")).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void donorRequiresNameAndExpensesRequireAvailableBalance() throws Exception {
        long id = pet();
        send("/api/donations", json.writeValueAsString(Map.of("amount", 2, "petId", id)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.donorName").exists());
        expense(id, "0.01", "none").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_BALANCE"));
        donate(id, "0.02").andExpect(status().isCreated());
        expense(id, "0.02", "ok").andExpect(status().isCreated());
        expense(id, "0.01", "too-much").andExpect(status().isConflict());
    }

    @Test
    void errorsDoNotExposeImplementationDetails() throws Exception {
        for (String path : new String[]{"/api/pets?budget=-1", "/api/pets?budget=0.001",
                "/api/pets?species=ERROR", "/api/pets/0", "/api/pets/test"}) {
            http.perform(get(path)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").exists())
                    .andExpect(jsonPath("$.trace").doesNotExist());
        }
        send("/api/pets", "{").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_JSON"));
        donate(999999, "10").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("PET_NOT_FOUND"));
        http.perform(get("/api/absent")).andExpect(status().isNotFound()).andExpect(jsonPath("$.trace").doesNotExist());
    }

    @Test
    void swaggerExamplesAreValidRequests() throws Exception {
        String spec = http.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString();
        var examples = json.readTree(spec).path("components").path("schemas");
        var petBody = examples.path("CreatePet").path("example");
        var petResponse = send("/api/pets", petBody.toString()).andExpect(status().isCreated()).andReturn();
        long petId = json.readTree(petResponse.getResponse().getContentAsString()).get("id").asLong();
        var donation = examples.path("CreateDonation").path("example").deepCopy();
        var expense = examples.path("CreateExpense").path("example").deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode) donation).put("petId", petId);
        ((com.fasterxml.jackson.databind.node.ObjectNode) expense).put("petId", petId);
        send("/api/donations", donation.toString()).andExpect(status().isCreated());
        send("/api/expenses", expense.toString()).andExpect(status().isCreated());
    }

    @Test
    void localFrontendAndSwaggerCanUseTheApi() throws Exception {
        http.perform(options("/api/donations").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "Content-Type, Idempotency-Key"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
        http.perform(get("/api/pets").header("Origin", "https://unauthorized.example")).andExpect(status().isForbidden());
        http.perform(get("/swagger-ui/index.html")).andExpect(status().isOk());
        http.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/pets/{id}/interest'].post").exists());
        http.perform(get("/images/pet-placeholder.svg")).andExpect(status().isOk());
    }
}
