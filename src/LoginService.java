import com.sun.net.httpserver.HttpExchange;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

public class LoginService {
    private static final String COOKIE = "resume_matcher_session";
    private static final int SESSION_SECONDS = 8 * 60 * 60;
    private final DatabaseManager store;
    private final SecureRandom random = new SecureRandom();

    public LoginService(DatabaseManager store) {
        this.store = store;
    }

    public String authenticate(String name, String password, boolean register) throws SQLException {
        String username = name.strip();

        if (!username.matches("[a-zA-Z0-9_.-]{3,32}")) {
            throw new IllegalArgumentException("Use 3 to 32 letters, numbers, dots, underscores or hyphens.");
        }
        if (password.length() < 8 || password.length() > 128 || password.isBlank()) {
            throw new IllegalArgumentException("Use a password with 8 to 128 characters.");
        }
        if (register) {
            byte[] salt = randomBytes(16);
            if (!store.insertUser(username, salt, hash(password, salt))) {
                throw new IllegalArgumentException("That username is already registered.");
            }
            return username;
        }

        DatabaseManager.PasswordRecord record = store.findPassword(username);
        byte[] calculated = hash(password, record == null ? new byte[16] : record.salt());
        return record != null && MessageDigest.isEqual(calculated, record.hash()) ? username : "";
    }

    public String currentUser(HttpExchange exchange) throws SQLException {
        String token = token(exchange);
        return validToken(token) ? store.sessionOwner(tokenHash(token)) : "";
    }

    public void signIn(HttpExchange exchange, String username) throws SQLException {
        String previous = token(exchange);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(32));
        // Store only the digest of the bearer token, never the token itself.
        store.createSession(tokenHash(token), username,
                OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(SESSION_SECONDS),
                validToken(previous) ? tokenHash(previous) : new byte[0]);
        setCookie(exchange, token, SESSION_SECONDS);
    }

    public void signOut(HttpExchange exchange) throws SQLException {
        String token = token(exchange);
        if (validToken(token)) store.deleteSession(tokenHash(token));
        setCookie(exchange, "", 0);
    }

    private static boolean validToken(String token) {
        return token.matches("[A-Za-z0-9_-]{43}");
    }

    static byte[] tokenHash(String token) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(
                    token.getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Session hashing is unavailable.", error);
        }
    }

    private void setCookie(HttpExchange exchange, String token, int age) {
        exchange.getResponseHeaders().set("Set-Cookie", COOKIE + "=" + token
                + "; Path=/; Max-Age=" + age + "; HttpOnly; SameSite=Strict");
    }

    private String token(HttpExchange exchange) {
        for (String header : exchange.getRequestHeaders().getOrDefault("Cookie", java.util.List.of())) {
            for (String cookie : header.split(";")) {
                String value = cookie.strip();
                if (value.startsWith(COOKIE + "=")) return value.substring(COOKIE.length() + 1);
            }
        }
        return "";
    }

    private byte[] randomBytes(int length) {
        byte[] bytes = new byte[length];
        random.nextBytes(bytes);
        return bytes;
    }

    private byte[] hash(String password, byte[] salt) {
        PBEKeySpec input = new PBEKeySpec(password.toCharArray(), salt, 600_000, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(input).getEncoded();
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Password hashing is unavailable.", error);
        } finally {
            input.clearPassword();
        }
    }

}
