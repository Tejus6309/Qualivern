import java.util.Locale;

/** Public login names are independent of the immutable Supabase/legacy owner ID. */
final class Usernames {
    private Usernames() {}

    static String normalize(String value) {
        String name = value.strip();
        if (!name.matches("[a-zA-Z0-9_.-]{3,32}")) {
            throw new IllegalArgumentException("Use 3 to 32 letters, numbers, dots, underscores or hyphens for your username.");
        }
        return name;
    }

    static String lookupKey(String value) {
        return normalize(value).toLowerCase(Locale.ROOT);
    }

    static String preferred(String value) {
        try { return normalize(value); }
        catch (IllegalArgumentException ignored) { return ""; }
    }

    static String fromEmail(String email, String owner) {
        String base = email.split("@", 2)[0].toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_.-]", "");
        if (base.length() < 3) return "user-" + owner.substring(0, Math.min(12, owner.length()));
        return base.substring(0, Math.min(32, base.length()));
    }

    static String withSuffix(String base, String suffix) {
        return base.substring(0, Math.min(base.length(), 32 - suffix.length() - 1)) + "-" + suffix;
    }
}
