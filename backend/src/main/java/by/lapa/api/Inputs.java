package by.lapa.api;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.regex.Pattern;

final class Inputs {
    private static final Pattern KEY = Pattern.compile("[A-Za-z0-9._:-]{1,100}");

    private Inputs() {}

    static String clean(String value) {
        if (value == null) return null;
        String text = value.replace('\u00a0', ' ').strip();
        return text.isEmpty() ? null : text;
    }

    static String required(String field, String value) {
        String text = clean(value);
        if (text == null) {
            throw ApiProblem.invalid(field, "donorName".equals(field)
                    ? "Укажите имя или выберите анонимный взнос." : "Заполните поле.");
        }
        return text;
    }

    static String httpsLink(String field, String value) {
        String text = clean(value);
        if (text == null) return null;
        try {
            URI uri = new URI(text);
            if ("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null) {
                return text;
            }
        } catch (URISyntaxException ignored) {
            // Use the same public error for a malformed URL or an unsupported scheme.
        }
        throw ApiProblem.invalid(field, "Нужна корректная ссылка https:// без логина и пароля.");
    }

    static void checkKey(String key) {
        if (key != null && !KEY.matcher(key).matches()) {
            throw ApiProblem.invalid("Idempotency-Key", "Ожидается ключ до 100 символов, например UUID.");
        }
    }
}
