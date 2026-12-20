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
                case "usernames" -> {
                    DatabaseManager store=new DatabaseManager();
                    String first=java.util.UUID.randomUUID().toString().replace("-",""), second=java.util.UUID.randomUUID().toString().replace("-","");
                    try {
                        store.ensureAuthIdentity(first,"qualivern-test@example.com");
                        store.ensureAuthIdentity(second,"qualivern-test@example.net");
                        if(!store.claimHandle(first,"Test.Qualivern"))throw new AssertionError("Initial username claim failed");
                        if(store.claimHandle(second,"test.qualivern"))throw new AssertionError("Duplicate username was accepted");
                        if(!store.displayIdentity(first).equals("Test.Qualivern"))throw new AssertionError("Username capitalization was not preserved");
                        if(!store.displayIdentity(second).equals("qualivern-test"))throw new AssertionError("Existing account fallback failed");
                        if(!store.findAuthIdentity("test.qualivern").owner().equals(first)||!store.findAuthIdentity("TEST.QUALIVERN").owner().equals(first))throw new AssertionError("Case-insensitive username lookup failed");
                        if(!store.changeHandle(first,"TEST.Qualivern").equals("TEST.Qualivern")||!store.displayIdentity(first).equals("TEST.Qualivern"))throw new AssertionError("Capitalization-only update failed");
                        try{store.changeHandle(second,"TEST.QUALIVERN");throw new AssertionError("Duplicate username update accepted");}catch(IllegalArgumentException expected){}
                        store.changeHandle(first,"New.Qualivern");
                        if(store.findAuthIdentity("test.qualivern")!=null||!store.findAuthIdentity("new.qualivern").owner().equals(first))throw new AssertionError("Username change did not preserve owner");
                        System.out.println("true");
                    } finally {store.deleteIdentity(first);store.deleteIdentity(second);}
                }
                default -> throw new IllegalArgumentException("Unknown test command.");
            }
        }
    }
}
