import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Executable regression tests; no live database or HTTP server is required. */
public class CoreTests {
    private static int passed;
    private static final SkillExtractor EXTRACTOR = new SkillExtractor();
    private static final Matcher MATCHER = new Matcher();

    @FunctionalInterface
    interface Checked { void run() throws Exception; }

    private static void check(String name, boolean condition) {
        if (!condition) throw new AssertionError(name);
        System.out.println("PASS " + (++passed) + " " + name);
    }

    private static void rejects(String name, Class<? extends Exception> type, Checked action) throws Exception {
        try {
            action.run();
        } catch (Exception error) {
            check(name, type.isInstance(error));
            return;
        }
        throw new AssertionError(name + " did not reject invalid input");
    }

    private static Resume resume(String text) {
        return new Resume(1, "Demo Candidate", text, EXTRACTOR.extractSkills(text));
    }

    private static Job job(int id, String text) {
        return new Job(id, "Demo Role", "Demo Company", text, EXTRACTOR.extractSkills(text));
    }

    private static byte[] wordDocument(String xml) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(xml.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return bytes.toByteArray();
    }

    private static byte[] atsWord(String body, String header) throws IOException {
        String start="<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>";
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try(ZipOutputStream zip=new ZipOutputStream(bytes)){
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write((start+body+"</w:body></w:document>").getBytes(StandardCharsets.UTF_8));zip.closeEntry();
            if(header!=null){zip.putNextEntry(new ZipEntry("word/header1.xml"));zip.write(("<w:hdr xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:p><w:r><w:t>"+header+"</w:t></w:r></w:p></w:hdr>").getBytes(StandardCharsets.UTF_8));zip.closeEntry();}
        }
        return bytes.toByteArray();
    }
    private static String atsParagraph(String text,int font){
        return "<w:p><w:r><w:rPr><w:sz w:val=\""+font+"\"/></w:rPr><w:t>"+text+"</w:t></w:r></w:p>";
    }
    private static byte[] atsPdf(boolean columns,boolean blank,boolean tiny,boolean extraBlank)throws IOException{
        try(var doc=new org.apache.pdfbox.pdmodel.PDDocument()){
            var page=new org.apache.pdfbox.pdmodel.PDPage();doc.addPage(page);
            if(!blank){
                var font=new org.apache.pdfbox.pdmodel.font.PDType1Font(org.apache.pdfbox.pdmodel.font.Standard14Fonts.FontName.HELVETICA);
                try(var content=new org.apache.pdfbox.pdmodel.PDPageContentStream(doc,page)){
                    for(int line=0;line<9;line++){
                        content.beginText();content.setFont(font,tiny?6:12);content.newLineAtOffset(45,720-line*20);
                        content.showText("Clinical research project sample");content.endText();
                        if(columns){content.beginText();content.setFont(font,12);content.newLineAtOffset(330,720-line*20);content.showText("Independent project activities");content.endText();}
                    }
                }
            }
            if(extraBlank)doc.addPage(new org.apache.pdfbox.pdmodel.PDPage());
            ByteArrayOutputStream out=new ByteArrayOutputStream();doc.save(out);return out.toByteArray();
        }
    }
    private static AtsChecker.Check atsCheck(AtsChecker.Result result,String id){
        return result.checks().stream().filter(c->c.id().equals(id)).findFirst().orElseThrow();
    }
    public static void main(String[] args) throws Exception {
        Path fixtures = Path.of(args[0]);

        check("Usernames retain the chosen capitalization", Usernames.normalize("  Tejus.Pathania ").equals("Tejus.Pathania"));
        check("Username lookup keys ignore capitalization", Usernames.lookupKey("Tejus.Pathania").equals(Usernames.lookupKey("TEJUS.PATHANIA")));
        check("Uppercase-only usernames are valid", Usernames.preferred("TEJUS").equals("TEJUS"));
        rejects("Email cannot be claimed as a username",IllegalArgumentException.class,()->Usernames.normalize("tejus@example.com"));
        rejects("Username rejects invalid characters",IllegalArgumentException.class,()->Usernames.normalize("hello world"));
        rejects("Username must have at least three characters",IllegalArgumentException.class,()->Usernames.normalize("ab"));
        check("Existing accounts receive an email-local-part username",Usernames.fromEmail("TejusPathania630@example.com","00000000000000000000000000000001").equals("tejuspathania630"));
        check("Collision suffix stays within username length limit",Usernames.withSuffix("a".repeat(32),"12345678").length()==32);

        var local = DeploymentConfig.from(Map.of(),null);
        check("Development binds only to loopback",local.bindAddress().equals("127.0.0.1")&&!local.secureCookies()&&local.port()==8080);
        check("Integration supports ephemeral local port",DeploymentConfig.from(Map.of(),"0").port()==0);
        check("Development rejects arbitrary Host",!local.allowsHost("example.com",8080)&&local.allowsHost("localhost:8080",8080));
        var live = DeploymentConfig.from(Map.of("RENDER_EXTERNAL_HOSTNAME","demo.onrender.com","PORT","10000","CAREER_ALLOWED_HOSTS","career.example.com"),null);
        check("Render binds externally with secure cookies",live.publicMode()&&live.secureCookies()&&live.bindAddress().equals("0.0.0.0")&&live.port()==10000);
        check("Render accepts configured public hostnames only",live.allowsHost("DEMO.ONRENDER.COM:443",10000)&&live.allowsHost("career.example.com",10000)&&!live.allowsHost("demo.onrender.com.evil.test",10000)&&!live.allowsHost("demo.onrender.com:10000",10000));
        check("Public POST accepts only same origin",live.allowsOrigin("demo.onrender.com","https://demo.onrender.com","same-origin",10000)&&!live.allowsOrigin("demo.onrender.com","http://demo.onrender.com","same-origin",10000)&&!live.allowsOrigin("demo.onrender.com","https://career.example.com","same-site",10000));
        check("Cross-site requests denied even without Origin",!live.allowsOrigin("demo.onrender.com",null,"cross-site",10000)&&live.allowsOrigin("demo.onrender.com",null,null,10000));
        rejects("Public mode requires hostname",IllegalArgumentException.class,()->DeploymentConfig.from(Map.of("CAREER_PUBLIC_MODE","true"),null));
        rejects("Wildcard hosts rejected",IllegalArgumentException.class,()->DeploymentConfig.from(Map.of("CAREER_PUBLIC_MODE","true","CAREER_ALLOWED_HOSTS","*.example.com"),null));
        rejects("Public mode requires verified TLS",IllegalArgumentException.class,()->DeploymentConfig.from(Map.of("RENDER_EXTERNAL_HOSTNAME","demo.onrender.com","SUPABASE_DB_SSL_MODE","disable"),null));
        rejects("Public mode rejects test schema",IllegalArgumentException.class,()->DeploymentConfig.from(Map.of("RENDER_EXTERNAL_HOSTNAME","demo.onrender.com","SUPABASE_DB_SCHEMA","resume_test"),null));
        var limit = new WindowLimit(2,60);
        check("Request budget blocks bursts then recovers",limit.takeAt(0)&&limit.takeAt(1)&&!limit.takeAt(2)&&limit.takeAt(60_000_000_000L)&&!limit.takeAt(60_000_000_000L));

        check("Skill matching is case insensitive", EXTRACTOR.extractSkills("java JAVA sql").equals(Set.of("Java", "SQL")));
        check("Java and JavaScript are distinct", EXTRACTOR.extractSkills("JavaScript").equals(Set.of("JavaScript")));
        check("C, C++ and C# are distinct", EXTRACTOR.extractSkills("C++ C#").equals(Set.of("C++", "C#")));
        check("Multiword skills normalize whitespace", EXTRACTOR.extractSkills("Data\nStructures").equals(Set.of("Data Structures")));
        check("Unrecognized words are ignored", EXTRACTOR.extractSkills("astronomy").isEmpty());
        check("Empty input has no skills", EXTRACTOR.extractSkills("").isEmpty());
        check("Skills format in sorted order", SkillExtractor.formatSkills(Set.of("SQL", "Java")).equals("Java, SQL"));
        check("Empty skill sets have a readable label", SkillExtractor.formatSkills(Set.of()).equals("(none)"));

        Resume candidate = resume("Java Git");
        Job partial = job(1, "Java SQL Git");
        MatchResult result = MATCHER.match(candidate, partial);
        check("Partial score rounds to 66.67%", MatchResult.formatPercentage(result.getMatchPercentage()).equals("66.67%"));
        check("Matched skills are the intersection", result.getMatchedSkills().equals(Set.of("Java", "Git")));
        check("Missing skills are the difference", result.getMissingSkills().equals(Set.of("SQL")));
        check("Partial match recommendation", result.getRecommendation().startsWith("Consider applying"));
        MatchResult complete = MATCHER.match(candidate, job(2, "Java Git"));
        check("Complete match is 100%", complete.getMatchPercentage() == 100.0);
        check("Complete match recommends applying", complete.getRecommendation().startsWith("Apply."));
        MatchResult zero = MATCHER.match(candidate, job(3, "Python"));
        check("No overlap is zero percent", zero.getMatchPercentage() == 0.0);
        check("Zero match identifies improvement", zero.getRecommendation().startsWith("Address the missing skills"));
        MatchResult unknown = MATCHER.match(candidate, job(4, "astronomy"));
        check("No known requirements returns N/A", unknown.getMatchPercentage() == null && MatchResult.formatPercentage(null).equals("N/A"));
        check("Unknown score recommends manual review", unknown.getRecommendation().startsWith("Review"));
        var ranked = MATCHER.rank(candidate, new ArrayList<>(List.of(job(4, "astronomy"), job(3, "Python"), partial, job(2, "Java Git"))));
        check("Rank orders score descending and N/A last", ranked.stream().map(r -> r.getJob().getJobId()).toList().equals(List.of(2, 1, 3, 4)));
        check("Rank handles an empty list", MATCHER.rank(candidate, new ArrayList<>()).isEmpty());
        result.getMatchedSkills().clear();
        candidate.getSkills().clear();
        partial.getRequiredSkills().clear();
        check("Domain collections are defensively copied", result.getMatchedSkills().size() == 2 && candidate.getSkills().size() == 2 && partial.getRequiredSkills().size() == 3);
        check("Text report includes score and calculation", result.generateSummary().contains("(2 / 3) x 100 = 66.67%"));
        check("Text report includes recommendation", result.generateSummary().contains(result.getRecommendation()));

        check("Form parser decodes spaces, Unicode and punctuation", WebMain.parseForm("name=Ren%C3%A9+A%26B&text=C%2B%2B").equals(Map.of("name", "René A&B", "text", "C++")));
        check("Empty form is supported", WebMain.parseForm("").isEmpty());
        rejects("Malformed URL encoding rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name=%GG"));
        rejects("Duplicate form keys rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name=A&name=B"));
        rejects("Missing equals sign rejected", IllegalArgumentException.class, () -> WebMain.parseForm("name"));
        rejects("Empty form key rejected", IllegalArgumentException.class, () -> WebMain.parseForm("=value"));
        check("Required text trims surrounding whitespace", WebMain.required(Map.of("title", " Java "), "title", "Title", 10).equals("Java"));
        rejects("Blank required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of("title", " "), "title", "Title", 10));
        rejects("Missing required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of(), "title", "Title", 10));
        rejects("Overlong required field rejected", IllegalArgumentException.class, () -> WebMain.required(Map.of("title", "long"), "title", "Title", 3));
        check("Saved ID must be canonical and positive", WebMain.savedId("1") == 1 && WebMain.savedId("-1") == 0 && WebMain.savedId("01") == 0 && WebMain.savedId("2147483648") == 0 && WebMain.savedId("abc") == 0);
        check("JSON escapes user-supplied quotes and control characters", WebMain.json("a\"b\nc\\d").equals("\"a\\\"b\\u000ac\\\\d\""));

        LoginService login = new LoginService(new DatabaseManager());
        rejects("Invalid username rejected before database access", IllegalArgumentException.class, () -> login.authenticate("bad user", "Password123", true));
        rejects("Short password rejected before database access", IllegalArgumentException.class, () -> login.authenticate("tester", "short", true));
        rejects("Whitespace-only password rejected", IllegalArgumentException.class, () -> login.authenticate("tester", "        ", true));
        check("PostgreSQL JDBC driver is present", Class.forName("org.postgresql.Driver") != null);
        rejects("Invalid database name rejected before connection", SQLException.class, () -> DatabaseManager.validateSchema("invalid;name"));

        ResumeFileReader reader = new ResumeFileReader();
        check("PDF fixture extracts text", !reader.read(Files.readAllBytes(fixtures.resolve("sample.pdf")), "pdf").isBlank());
        check("DOCX fixture extracts text", !reader.read(Files.readAllBytes(fixtures.resolve("sample.docx")), "docx").isBlank());
        rejects("Corrupt PDF rejected", IOException.class, () -> reader.read("not a pdf".getBytes(StandardCharsets.UTF_8), "pdf"));
        rejects("Corrupt DOCX rejected", IOException.class, () -> reader.read("not a docx".getBytes(StandardCharsets.UTF_8), "docx"));
        rejects("Empty file rejected", IOException.class, () -> reader.read(new byte[0], "pdf"));
        rejects("Oversized file rejected", IOException.class, () -> reader.read(new byte[ResumeFileReader.MAX_BYTES + 1], "docx"));
        rejects("Unsupported format rejected", IOException.class, () -> reader.read(new byte[]{1}, "txt"));
        byte[] maliciousXml = wordDocument("<!DOCTYPE x [<!ENTITY example SYSTEM 'file:///not-a-real-file'>]><x>&example;</x>");
        rejects("DOCX external entity declarations rejected", IOException.class, () -> reader.read(maliciousXml, "docx"));
        byte[] emptyXml = wordDocument("<w:document xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'><w:body/></w:document>");
        rejects("DOCX with no selectable text rejected", IOException.class, () -> reader.read(emptyXml, "docx"));

        String report = ReportManager.formatReport(result.generateSummary());
        check("Report formatting preserves content", report.contains("RESUME MATCH REPORT") && report.contains(result.getRecommendation()));
        check("Session token uses a SHA-256 digest", LoginService.tokenHash("sample").length == 32
                && java.util.Arrays.equals(LoginService.tokenHash("sample"), LoginService.tokenHash("sample"))
                && !java.util.Arrays.equals(LoginService.tokenHash("sample"), LoginService.tokenHash("other")));
        check("Greenhouse import constructs fixed public API URL", JobImport.target("https://job-boards.greenhouse.io/example/jobs/123?tracking=1").api().toString().equals("https://boards-api.greenhouse.io/v1/boards/example/jobs/123"));
        check("Lever import constructs fixed API URL", JobImport.target("https://jobs.lever.co/example/12345678-1234-1234-1234-123456789abc").api().getHost().equals("api.lever.co"));
        rejects("Job importer refuses loopback SSRF", IllegalArgumentException.class, () -> JobImport.target("https://127.0.0.1/admin"));
        rejects("Job importer refuses userinfo spoofing", IllegalArgumentException.class, () -> JobImport.target("https://boards.greenhouse.io@127.0.0.1/example/jobs/123"));
        rejects("Job importer refuses unsupported sites without scraping", IllegalArgumentException.class, () -> JobImport.target("https://www.linkedin.com/jobs/view/123"));
        rejects("Unsafe source URL rejected", IllegalArgumentException.class, () -> JobImport.validateLink("javascript:alert(1)"));
        check("Evidence matching normalizes line breaks", CareerAI.grounded("Clinical\nresearch coordinator", "clinical research coordinator"));
        check("Invented evidence rejected", !CareerAI.grounded("Clinical research coordinator", "Registered nurse"));
        check("Tailoring cannot add an unverified numerical result", !CareerAI.preservesNumericEvidence("Built a dashboard", "Built a dashboard for 100 users"));
        check("Tailoring cannot invent a percentage from a number", !CareerAI.preservesNumericEvidence("Built 5 components", "Improved output by 5%"));
        check("Tailoring may preserve an existing numerical claim", CareerAI.preservesNumericEvidence("Built 5 components", "Created 5 components"));
        var reqs = CareerAI.array(CareerAI.decode("""
                {"requirements":[{"label":"Clinical research","category":"experience","priority":"required","evidence":"Clinical research"},
                {"label":"Data analysis","category":"skill","priority":"preferred","evidence":"Data analysis"},
                {"label":"Licensure","category":"certification","priority":"required","evidence":"Licensure"}]}
                """),"requirements",60);
        var comparisons=CareerAI.decode("""
                {"matches":[{"index":0,"status":"exact","evidence":"Clinical research","reason":"Direct","nextStep":"Retain"},
                {"index":1,"status":"transferable","evidence":"Data collection","reason":"Related but not proof","nextStep":"Practice"},
                {"index":2,"status":"unverified","evidence":"","reason":"Not stated","nextStep":"Verify"}]}
                """);
        CareerAI.validateMatch(comparisons,reqs,"Clinical research and Data collection");
        var intelligence=CareerAI.score(reqs,comparisons);
        check("Weighted score uses mandatory weight and partial credit", intelligence.path("score").asDouble()==47.9);
        check("Mandatory count separates unverified qualification", intelligence.path("mandatoryConfirmed").asInt()==1 && intelligence.path("mandatoryTotal").asInt()==2);
        check("Job quotation and resume quotation kept separately", intelligence.path("requirements").path(1).path("requirementEvidence").asText().equals("Data analysis"));
        rejects("Invalid match cannot invent resume evidence", IllegalArgumentException.class, () -> CareerAI.validateMatch(comparisons,reqs,"Different experience"));
        rejects("Incomplete model results fail validation", IllegalArgumentException.class, () -> CareerAI.validateMatch(CareerAI.decode("{\"matches\":[]}"),reqs,"Clinical research"));
        check("No qualification yields unavailable score", CareerAI.score(List.of(),CareerAI.decode("{\"matches\":[]}")).path("score").isNull());
        check("Supabase user IDs are stable backend owners", SupabaseAuth.owner(CareerAI.decode("{\"id\":\"12345678-1234-1234-1234-123456789abc\"}")).equals("12345678123412341234123456789abc"));
        rejects("Malformed auth identity rejected", IllegalArgumentException.class, () -> SupabaseAuth.owner(CareerAI.decode("{\"id\":\"invalid\"}")));
        AtsChecker ats=new AtsChecker();
        String body="Alex Candidate\nalex@example.com\n+91 9876543210\nExperience\nClinical research coordinator\nEducation\nBachelor degree\nSkills\nResearch";
        var textResult=ats.text(body);
        check("ATS text coverage excludes the original file and all layout criteria",textResult.assessed()==44&&textResult.total()==100&&atsCheck(textResult,"selectable").status().equals("unknown")&&atsCheck(textResult,"tables").status().equals("unknown"));
        check("ATS detects common heading categories and contact",textResult.sections().containsAll(List.of("Experience","Education","Skills"))&&atsCheck(textResult,"email").status().equals("pass")&&atsCheck(textResult,"phone").status().equals("pass"));
        check("ATS does not treat a date range as a phone",atsCheck(ats.text("Experience\n2020 - 2024\nResearch"),"phone").status().equals("warning"));
        check("ATS flags replacement glyphs",atsCheck(ats.text("Experience \uFFFD"),"characters").status().equals("warning"));
        check("ATS score is calculated only from assessed weight",textResult.score()==Math.round(textResult.earned()*100/textResult.assessed()));
        check("ATS serializes structured checks and live preview",CareerAI.JSON.valueToTree(textResult).path("checks").size()==12&&CareerAI.JSON.valueToTree(textResult).path("preview").asText().equals(body));
        rejects("ATS rejects empty paste",IllegalArgumentException.class,()->ats.text(" "));
        rejects("ATS rejects oversized file",IOException.class,()->ats.file(new byte[ResumeFileReader.MAX_BYTES+1],"pdf"));
        rejects("ATS rejects corrupt PDF",IOException.class,()->ats.file("not a PDF".getBytes(StandardCharsets.UTF_8),"pdf"));
        rejects("ATS rejects malformed/untrusted Word XML",IOException.class,()->ats.file(maliciousXml,"docx"));
        var docxResult=ats.file(atsWord(atsParagraph("Alex Candidate",24)+atsParagraph("alex@example.com",20)+atsParagraph("Skills",20)+atsParagraph("Education",20),null),"docx");
        check("ATS DOCX inspects structures and explicit sizes",docxResult.assessed()==100&&atsCheck(docxResult,"tables").status().equals("pass")&&atsCheck(docxResult,"font").status().equals("pass"));
        var risky=ats.file(atsWord(atsParagraph("Experience",12)+"<w:tbl><w:tr><w:tc>"+atsParagraph("Research",20)+"</w:tc></w:tr></w:tbl><w:txbxContent>"+atsParagraph("Important text",20)+"</w:txbxContent><w:sectPr><w:cols w:num=\"2\"/></w:sectPr>","alex@example.com"),"docx");
        check("ATS DOCX detects tables, columns, boxes, contact in headers and small fonts",List.of("tables","columns","boxes","headers","font").stream().allMatch(id->atsCheck(risky,id).status().equals("warning")));
        var implicit=ats.file(wordDocument("<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:t>Research</w:t></w:r></w:p></w:body></w:document>"),"docx");
        check("ATS does not claim inherited Word font sizes are verified",atsCheck(implicit,"font").status().equals("unknown"));
        var pdfResult=ats.file(atsPdf(false,false,false,false),"pdf");
        check("ATS PDF evaluates selectable text and leaves unsupported structural checks unknown",pdfResult.assessed()==84&&atsCheck(pdfResult,"selectable").status().equals("pass")&&atsCheck(pdfResult,"tables").status().equals("unknown")&&atsCheck(pdfResult,"columns").status().equals("pass"));
        var twoColumns=ats.file(atsPdf(true,false,true,false),"pdf");
        check("ATS PDF position heuristic detects repeated column gaps",atsCheck(twoColumns,"columns").status().equals("warning"));
        check("ATS PDF detects small positioned text",atsCheck(twoColumns,"font").status().equals("warning"));
        var emptyPdf=ats.file(atsPdf(false,true,false,false),"pdf");
        check("ATS blank PDF returns zero with only extraction assessed",emptyPdf.score()==0&&emptyPdf.assessed()==20&&atsCheck(emptyPdf,"selectable").status().equals("fail"));
        check("ATS mixed text and blank PDF pages flagged",atsCheck(ats.file(atsPdf(false,false,false,true),"pdf"),"selectable").status().equals("warning"));
                System.out.println("All " + passed + " Java core tests passed.");
    }
}
