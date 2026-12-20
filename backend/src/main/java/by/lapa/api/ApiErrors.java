package by.lapa.api;

import by.lapa.api.ApiModels.ErrorView;
import com.fasterxml.jackson.databind.JsonMappingException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

@RestControllerAdvice
class ApiErrors {
    private static final Logger LOG = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(ApiProblem.class)
    ResponseEntity<ErrorView> business(ApiProblem problem) {
        return ResponseEntity.status(problem.status)
                .body(new ErrorView(problem.code, problem.getMessage(), problem.fields));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorView> invalidBody(MethodArgumentNotValidException ex) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            String message = switch (String.valueOf(error.getCode())) {
                case "NotBlank", "NotNull" -> "Заполните поле.";
                case "Positive" -> error.getField().equals("petId")
                        ? "Укажите ID питомца." : "Сумма должна быть больше нуля.";
                case "PositiveOrZero" -> "Возраст не может быть отрицательным.";
                case "Digits" -> "Допустимо до 10 цифр до запятой и до двух после неё.";
                case "Size" -> error.getField().equals("password") ? "Пароль от 8 до 72 символов." : "Слишком длинное значение.";
                case "Pattern" -> "Логин от 3 до 40 символов. Используйте латинские буквы, цифры, точку, дефис или подчёркивание.";
                case "PastOrPresent" -> "Дата расхода не может быть в будущем.";
                default -> "Проверьте значение.";
            };
            fields.putIfAbsent(error.getField(), message);
        }
        return ResponseEntity.badRequest().body(new ErrorView("VALIDATION_ERROR", "Проверьте поля запроса.", fields));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorView> badJson(HttpMessageNotReadableException ex) {
        if (ex.getCause() instanceof JsonMappingException cause && !cause.getPath().isEmpty()) {
            String field = cause.getPath().getFirst().getFieldName();
            if (field != null && field.matches("[a-zA-Z0-9_]{1,64}")) {
                return business(ApiProblem.invalid(field, "Проверьте название и формат поля."));
            }
        }
        return error(400, "INVALID_JSON", "Проверьте формат JSON.");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorView> wrongType(MethodArgumentTypeMismatchException ex) {
        return business(ApiProblem.invalid(ex.getName(), "Недопустимое значение параметра."));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<ErrorView> badParameter(HandlerMethodValidationException ex) {
        String field = ex.getParameterValidationResults().getFirst().getMethodParameter().getParameterName();
        return business(ApiProblem.invalid(field == null ? "query" : field, "Проверьте значение параметра."));
    }

    @ExceptionHandler(ConcurrencyFailureException.class)
    ResponseEntity<ErrorView> busy() {
        return error(409, "BUSY", "Сейчас данные меняются. Повторите запрос.");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorView> unexpected(Exception ex) {
        if (ex instanceof ErrorResponse http && http.getStatusCode().is4xxClientError()) {
            int status = http.getStatusCode().value();
            String message = switch (status) {
                case 404 -> "Адрес не найден.";
                case 405 -> "Метод запроса не поддерживается.";
                case 415 -> "Отправьте данные в формате application/json.";
                default -> "Проверьте параметры запроса.";
            };
            return error(status, "HTTP_" + status, message);
        }
        LOG.error("Ошибка обработки запроса", ex);
        return error(HttpStatus.INTERNAL_SERVER_ERROR.value(), "INTERNAL_ERROR", "Не удалось обработать запрос.");
    }

    private static ResponseEntity<ErrorView> error(int status, String code, String message) {
        return ResponseEntity.status(status).body(new ErrorView(code, message, Map.of()));
    }
}
