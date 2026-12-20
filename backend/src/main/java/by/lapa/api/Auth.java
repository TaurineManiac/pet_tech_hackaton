package by.lapa.api;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

@Service
class Auth {
    record Credentials(@NotBlank @Pattern(regexp="[a-zA-Z0-9._-]{3,40}") String login,
                       @NotBlank @Size(min=8,max=72) String password) {}
    record Actor(long id, String login, boolean admin) {}
    record Session(String token, Actor user, Instant expiresAt) {}

    static final String COOKIE = "pmp_session";
    static final int SESSION_SECONDS = 8 * 3600;
    private final Accounts accounts;
    private final HttpServletRequest request;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(11);
    private final SecureRandom random = new SecureRandom();
    private final Map<String,Session> sessions = new ConcurrentHashMap<>();
    private final String adminHash;
    private final String dummy = passwords.encode(UUID.randomUUID().toString());

    Auth(Accounts accounts, HttpServletRequest request,
         @Value("${APP_ADMIN_PASSWORD:}") String configured,
         @Value("${app.gallery:false}") boolean web,
         @Value("${DB_PATH:./data/pet-my-pet}") String database) throws IOException {
        String secret = AdminPassword.resolve(configured, web, database);
        this.accounts = accounts;
        this.request = request;
        if (!secret.isEmpty() && (secret.isBlank() || secret.length() < 12 || bytes(secret) > 72)) {
            throw new IllegalArgumentException("APP_ADMIN_PASSWORD: 12+ characters, at most 72 UTF-8 bytes");
        }
        adminHash = secret.isEmpty() ? null : passwords.encode(secret);
    }

    private static int bytes(String s) { return s.getBytes(StandardCharsets.UTF_8).length; }

    private String loginName(Credentials c) {
        if (bytes(c.password()) > 72) throw ApiProblem.invalid("password", "Максимум 72 байта UTF-8.");
        return c.login().toLowerCase(Locale.ROOT);
    }

    Session register(Credentials c) {
        Account a = new Account();
        a.login = loginName(c);
        if (a.login.equals("admin")) throw taken();
        a.passwordHash = passwords.encode(c.password());
        try {
            accounts.saveAndFlush(a);
        } catch (DataIntegrityViolationException duplicate) {
            throw taken();
        }
        return issue(new Actor(a.id, a.login, false));
    }

    private ApiProblem taken() {
        return ApiProblem.conflict("LOGIN_TAKEN", "Логин занят.");
    }

    Session login(Credentials c) {
        String login = loginName(c);
        if (login.equals("admin")) {
            if (passwords.matches(c.password(), adminHash == null ? dummy : adminHash) && adminHash != null)
                return issue(new Actor(-1, "admin", true));
        } else {
            Account a = accounts.findByLogin(login).orElse(null);
            if (passwords.matches(c.password(), a == null ? dummy : a.passwordHash) && a != null)
                return issue(new Actor(a.id, login, false));
        }
        throw new ApiProblem(HttpStatus.UNAUTHORIZED, "INVALID_LOGIN", "Неверный логин или пароль.", Map.of());
    }

    private Session issue(Actor actor) {
        if (webClient()) logout();
        Instant now = Instant.now();
        sessions.values().removeIf(s -> !now.isBefore(s.expiresAt()));
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Session session = new Session(token, actor, now.plusSeconds(SESSION_SECONDS));
        sessions.put(token, session);
        return session;
    }

    // The SPA uses a same-origin, non-simple request header. It is deliberately
    // excluded from the cross-origin allowlist. Scripts cannot read the cookie.
    boolean webClient() {
        return "web".equals(request.getHeader("X-Pet-Client"));
    }

    private String token() {
        if (webClient()) {
            Cookie[] cookies = request.getCookies();
            if (cookies != null) {
                for (Cookie c : cookies) if (COOKIE.equals(c.getName())) return c.getValue();
            }
            return "";
        }
        String h = request.getHeader("Authorization");
        return h != null && h.startsWith("Bearer ") ? h.substring(7) : "";
    }

    Actor optional() {
        String key = token();
        Session s = sessions.get(key);
        if (s == null) return null;
        if (Instant.now().isBefore(s.expiresAt())) return s.user();
        sessions.remove(key, s);
        return null;
    }

    Actor current() {
        Actor user = optional();
        if (user == null)
            throw new ApiProblem(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "Войдите в аккаунт.", Map.of());
        return user;
    }

    Actor admin() {
        Actor actor = current();
        if (!actor.admin()) throw forbidden("ADMIN_ONLY", "Требуются права администратора.");
        return actor;
    }

    static ApiProblem forbidden(String code, String message) {
        return new ApiProblem(HttpStatus.FORBIDDEN, code, message, Map.of());
    }

    void logout() { sessions.remove(token()); }
}

@RestController
@RequestMapping("/api/auth")
class AuthController {
    record Identity(Auth.Actor user, List<Long> ownedPetIds) {}
    private final Auth auth;
    private final PetRepository pets;
    private final boolean secure;

    AuthController(Auth auth, PetRepository pets, @Value("${APP_SECURE_COOKIES:false}") boolean secure) {
        this.auth = auth;
        this.pets = pets;
        this.secure = secure;
    }

    private void cookie(HttpServletRequest request, HttpServletResponse response, String value, int seconds) {
        ResponseCookie cookie = ResponseCookie.from(Auth.COOKIE, value)
                .httpOnly(true).secure(secure || request.isSecure()).path("/api")
                .sameSite("Strict").maxAge(seconds).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private Identity identity(Auth.Actor actor) {
        return new Identity(actor, actor == null ? List.of() : pets.ownedIds(actor.id()));
    }

    private Object signedIn(Auth.Session session, HttpServletRequest request, HttpServletResponse response) {
        if (!auth.webClient()) return session;
        cookie(request, response, session.token(), Auth.SESSION_SECONDS);
        return identity(session.user());
    }

    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED)
    Object register(@Valid @RequestBody Auth.Credentials input, HttpServletRequest req, HttpServletResponse res) {
        return signedIn(auth.register(input), req, res);
    }

    @PostMapping("/login")
    Object login(@Valid @RequestBody Auth.Credentials input, HttpServletRequest req, HttpServletResponse res) {
        return signedIn(auth.login(input), req, res);
    }

    @GetMapping("/session")
    Identity session() { return identity(auth.optional()); }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @GetMapping("/me")
    Auth.Actor me() { return auth.current(); }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @PostMapping("/logout") @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest req, HttpServletResponse res) {
        auth.logout();
        if (auth.webClient()) cookie(req, res, "", 0);
    }
}
