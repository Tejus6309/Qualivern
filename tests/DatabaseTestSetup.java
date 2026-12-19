import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

/** Creates and removes only the randomly named schema used by verify.mjs. */
public class DatabaseTestSetup {
    public static void main(String[] args) throws Exception {
        if (args.length != 2 || !args[1].matches("resume_test_[a-f0-9]{32}")) {
            throw new IllegalArgumentException("Expected a temporary test schema.");
        }
        try (Connection connection = DatabaseManager.connectTo(args[1]);
             Statement statement = connection.createStatement()) {
            switch (args[0]) {
                case "create" -> statement.executeUpdate("CREATE SCHEMA " + args[1]);
                case "drop" -> statement.executeUpdate("DROP SCHEMA " + args[1] + " CASCADE");
                case "report-count" -> {
                    try (ResultSet result = statement.executeQuery("SELECT count(*) FROM reports WHERE owner = 'tester'")) {
                        result.next();
                        System.out.println(result.getInt(1));
                    }
                }
                case "report-append" -> {
                    try (ResultSet result = statement.executeQuery("""
                            SELECT body FROM reports WHERE owner = 'tester' AND resume_id = 1
                            """)) {
                        System.out.println(result.next() && result.getString(1).split("Candidate Name:").length == 3);
                    }
                }
                case "report-recommendation" -> {
                    try (ResultSet result = statement.executeQuery("""
                            SELECT EXISTS(SELECT 1 FROM reports WHERE owner = 'tester'
                                AND body LIKE '%Application Suggestion: Apply.%')
                            """)) {
                        result.next();
                        System.out.println(result.getBoolean(1));
                    }
                }
                default -> throw new IllegalArgumentException("Unknown test command.");
            }
        }
    }
}
