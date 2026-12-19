import java.sql.SQLException;
import java.util.UUID;

public class ReportManager {
    private final DatabaseManager store;
    // Retain the original behavior of appending to a report for a resume during a server run.
    private final String runId = UUID.randomUUID().toString();

    public ReportManager(DatabaseManager store) {
        this.store = store;
    }

    public String export(String owner, Reportable result, int resumeId) throws SQLException {
        String key = "run_" + runId + "_resume_" + resumeId + "_match_report";
        store.saveReport(owner, key, resumeId, formatReport(result.generateSummary()));
        return key;
    }

    public String exportStandalone(String owner, String summary) throws SQLException {
        String key = "match_report_" + UUID.randomUUID();
        store.saveReport(owner, key, null, formatReport(summary));
        return key;
    }

    static String formatReport(String summary) {
        String header = "========================================";
        return String.format("%s%n          RESUME MATCH REPORT%n%s%n%n%s%n%n%s%n%n",
                header, header, summary.stripTrailing(), header);
    }
}
