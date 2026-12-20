package by.lapa.api;

import java.util.Map;
import org.springframework.http.HttpStatus;

class ApiProblem extends RuntimeException {
    final HttpStatus status;
    final String code;
    final Map<String, String> fields;

    private ApiProblem(HttpStatus status, String code, String message, Map<String, String> fields) {
        super(message);
        this.status = status;
        this.code = code;
        this.fields = fields;
    }

    static ApiProblem invalid(String field, String message) {
        return new ApiProblem(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Проверьте поля запроса.",
                Map.of(field, message));
    }

    static ApiProblem petNotFound() {
        return new ApiProblem(HttpStatus.NOT_FOUND, "PET_NOT_FOUND", "Питомец не найден.", Map.of());
    }

    static ApiProblem conflict(String code, String message) {
        return new ApiProblem(HttpStatus.CONFLICT, code, message, Map.of());
    }

    static ApiProblem keyConflict() {
        return conflict("IDEMPOTENCY_CONFLICT", "Ключ уже использован для операции с другими данными.");
    }
}
