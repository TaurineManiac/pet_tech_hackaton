package by.lapa.api;

import jakarta.servlet.http.HttpServletRequest;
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

    private final Accounts accounts;
    private final HttpServletRequest request;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(11);
    private final SecureRandom random = new SecureRandom();
    private final Map<String,Session> sessions = new ConcurrentHashMap<>();
    private final String adminHash;
    private final String dummy = passwords.encode(UUID.randomUUID().toString());

    Auth(Accounts accounts, HttpServletRequest request, @Value("${APP_ADMIN_PASSWORD:}") String secret) {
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
        Instant now = Instant.now();
        sessions.values().removeIf(s -> !now.isBefore(s.expiresAt()));
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Session session = new Session(token, actor, now.plusSeconds(28800));
        sessions.put(token, session);
        return session;
    }

    private String token() {
        String h = request.getHeader("Authorization");
        return h != null && h.startsWith("Bearer ") ? h.substring(7) : "";
    }

    Actor current() {
        Session s = sessions.get(token());
        if (s == null || !Instant.now().isBefore(s.expiresAt()))
            throw new ApiProblem(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "Войдите в аккаунт.", Map.of());
        return s.user();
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
    private final Auth auth;
    AuthController(Auth auth) { this.auth = auth; }

    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED)
    Auth.Session register(@Valid @RequestBody Auth.Credentials input) { return auth.register(input); }

    @PostMapping("/login")
    Auth.Session login(@Valid @RequestBody Auth.Credentials input) { return auth.login(input); }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @GetMapping("/me")
    Auth.Actor me() { return auth.current(); }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name="session")
    @PostMapping("/logout") @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout() { auth.logout(); }
}
