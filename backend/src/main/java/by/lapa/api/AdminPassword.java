package by.lapa.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.SecureRandom;
import java.util.Base64;

final class AdminPassword {
    private AdminPassword() {}

    // Only the local operator can read this per-installation secret.
    static String resolve(String configured, boolean web, String database) throws IOException {
        if (!configured.isEmpty() || !web) return configured;
        Path dir = Path.of(database).toAbsolutePath().normalize().getParent();
        Files.createDirectories(dir);
        Path password = dir.resolve("admin-password");
        if (Files.notExists(password)) {
            byte[] bytes = new byte[18];
            new SecureRandom().nextBytes(bytes);
            String value = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            if (Files.getFileStore(dir).supportsFileAttributeView("posix")) {
                Files.createFile(password, PosixFilePermissions.asFileAttribute(
                        PosixFilePermissions.fromString("rw-------")));
            } else {
                Files.createFile(password);
            }
            Files.writeString(password, value + System.lineSeparator(), StandardCharsets.UTF_8);
        }
        String value = Files.readString(password, StandardCharsets.UTF_8).strip();
        if (value.isBlank()) throw new IOException("Empty admin-password file. Set APP_ADMIN_PASSWORD.");
        return value;
    }
}
