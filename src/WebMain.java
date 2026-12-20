import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;
import java.util.TreeSet;

public class WebMain {
    private final DatabaseManager store = new DatabaseManager();
    private final DeploymentConfig deployment;
    private final LoginService login = new LoginService(store); private final SupabaseAuth auth; private final boolean localTest;
    private final SkillExtractor extractor = new SkillExtractor();
    private final CareerAI ai = new CareerAI(store);
    private final ReportManager reports = new ReportManager(store);
    private final ResumeFileReader files = new ResumeFileReader(); private final AtsChecker ats = new AtsChecker();
    private final Path webDirectory;
    private final String page;
    private final WindowLimit loginLimit=new WindowLimit(60,60), registrationLimit=new WindowLimit(12,60);
    private final WindowLimit recoveryLimit=new WindowLimit(12,60);
    private static final java.util.Set<String> PUBLIC_GUIDES=java.util.Set.of("/demo","/ats-checker","/resume-analyzer","/job-match","/resume-tailoring","/skill-gap-analysis","/interview-preparation","/career-roadmap","/privacy","/terms","/support","/methodology");
    private final java.util.concurrent.Semaphore heavyRequests=new java.util.concurrent.Semaphore(2,true);
    private final java.util.Set<String> activeMutations=java.util.concurrent.ConcurrentHashMap.newKeySet();
    private static final java.util.Set<String> HEAVY=java.util.Set.of("/match","/career-profile","/career-advice","/extract","/ats-file","/ats-text","/job-import");

    public WebMain(Path webDirectory) throws IOException { this(webDirectory,DeploymentConfig.from(System.getenv(),null)); }
    WebMain(Path webDirectory,DeploymentConfig deployment) throws IOException {
        this.deployment=deployment;
        this.auth=new SupabaseAuth(store,deployment.secureCookies());
        this.localTest=!deployment.publicMode() && System.getenv().getOrDefault("SUPABASE_DB_SCHEMA","").matches("resume_test_[a-f0-9]{32}") && List.of("localhost","127.0.0.1").contains(System.getenv().getOrDefault("SUPABASE_DB_HOST",""));
        if(deployment.publicMode()){
            if(System.getenv().getOrDefault("SUPABASE_URL","").isBlank()||System.getenv().getOrDefault("SUPABASE_PUBLISHABLE_KEY","").isBlank())throw new IOException("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for public hosting.");
            String certificate=System.getenv().getOrDefault("SUPABASE_DB_SSL_ROOT_CERT","");
            if(!certificate.isBlank()&&!Files.isReadable(Path.of(certificate)))throw new IOException("The configured Supabase TLS root certificate is not readable.");
        }
        this.webDirectory = webDirectory;
        page = Files.readString(webDirectory.resolve("index.html"));
        try {
            store.initialize();
        } catch (SQLException error) {
            throw new IOException("Could not initialize Supabase PostgreSQL. Check SUPABASE_DB_* connection settings, TLS certificate and database permissions. SQLSTATE: " + error.getSQLState());
        }
    }

    public static void main(String[] args) throws IOException {
        DeploymentConfig deployment=DeploymentConfig.from(System.getenv(),args.length==0?null:args[0]);
        Path webDirectory = args.length > 1 ? Path.of(args[1]) : Path.of("web");
        WebMain app = new WebMain(webDirectory,deployment);
        HttpServer server = HttpServer.create(new InetSocketAddress(deployment.bindAddress(), deployment.port()), 0);
        server.createContext("/", app::handle);
        var executor=new java.util.concurrent.ThreadPoolExecutor(8,8,0,java.util.concurrent.TimeUnit.SECONDS,new java.util.concurrent.ArrayBlockingQueue<>(64),new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy()); server.setExecutor(executor);
        Runtime.getRuntime().addShutdownHook(new Thread(()->{server.stop(5);executor.shutdown();})); server.start();
        System.out.println(deployment.publicMode()?"Public web service listening on port "+server.getAddress().getPort():"Open http://127.0.0.1:"+server.getAddress().getPort());
    }

    private void handle(HttpExchange exchange) throws IOException {
        try (exchange) {
            int port = exchange.getLocalAddress().getPort();
            String host = exchange.getRequestHeaders().getFirst("Host");
            if (!deployment.allowsHost(host,port)||exchange.getRequestHeaders().getOrDefault("Host",List.of()).size()!=1) {
                send(exchange, 403, "text/plain", "This hostname is not configured for the application.");
                return;
            }
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            if(method.equals("GET")&&path.length()>1&&path.endsWith("/")&&PUBLIC_GUIDES.contains(path.substring(0,path.length()-1))){
                exchange.getResponseHeaders().set("Location",path.substring(0,path.length()-1));send(exchange,308,"text/plain","Moved permanently.");return;
            }
            if(method.equals("GET")&&path.equals("/healthz")){
                // The server only starts after schema initialization; this lightweight probe
                // avoids recurring database and AI traffic or revealing configuration.
                send(exchange,200,"application/json","{\"status\":\"ok\"}");
                return;
            }
            if(method.equals("POST")&&(!deployment.allowsOrigin(host,exchange.getRequestHeaders().getFirst("Origin"),exchange.getRequestHeaders().getFirst("Sec-Fetch-Site"),port)||exchange.getRequestHeaders().getOrDefault("Origin",List.of()).size()>1)){
                send(exchange,403,"text/plain","Submit requests from this website only.");return;
            }
            boolean heavy=false;String mutationOwner=null;
            try {
                if (method.equals("GET") && path.equals("/session")) {
                    sendUser(exchange, store.displayIdentity(currentOwner(exchange)));
                    return;
                }
                boolean post = method.equals("POST")
                        && "1".equals(exchange.getRequestHeaders().getFirst("X-Resume-Matcher"));
                if (post && (path.equals("/login") || path.equals("/register"))) {
                    if(deployment.publicMode()&&(!loginLimit.take()||(path.equals("/register")&&!registrationLimit.take()))){exchange.getResponseHeaders().set("Retry-After","60");send(exchange,429,"text/plain","Too many sign-in requests. Try again in a minute.");return;}
                    Map<String, String> form = readForm(exchange);
                    String username = localTest ? login.authenticate(form.getOrDefault("username", ""),
                            form.getOrDefault("password", ""), path.equals("/register")) : auth.authenticate(exchange,form.getOrDefault("username",""),form.getOrDefault("email",""),form.getOrDefault("password",""),path.equals("/register"));
                    if (username.isEmpty()) {
                        send(exchange, 401, "text/plain", "Username, email or password is incorrect.");
                    } else {
                        if(localTest) login.signIn(exchange, username);
                        sendUser(exchange, store.displayIdentity(username));
                    }
                    return;
                }
                if(post&&List.of("/auth-recover","/auth-resend","/auth-reset").contains(path)){
                    if(!recoveryLimit.take()){exchange.getResponseHeaders().set("Retry-After","60");send(exchange,429,"text/plain","Too many recovery requests. Try again in a minute.");return;}
                    if(localTest){send(exchange,503,"text/plain","Email recovery requires the configured Supabase Auth service.");return;}
                    if(!path.equals("/auth-resend")&&!Boolean.parseBoolean(System.getenv().getOrDefault("CAREER_RECOVERY_OTP_ENABLED","false"))){send(exchange,503,"text/plain","Email code recovery has not been configured for this deployment. Contact the maintainer.");return;}
                    var form=readForm(exchange);
                    String email=required(form,"email","Email",254);
                    if(path.equals("/auth-reset"))auth.resetPassword(exchange,email,required(form,"code","Recovery code",10),form.getOrDefault("password",""));
                    else auth.recover(email,path.equals("/auth-resend"));
                    send(exchange,200,"application/json","{\"ok\":true}");return;
                }
                if (post && path.equals("/logout")) {
                    if(localTest) login.signOut(exchange); else auth.logout(exchange);
                    sendUser(exchange, "");
                    return;
                }
                boolean publicGuide=PUBLIC_GUIDES.contains(path);
                boolean asset = method.equals("GET")
                        && (publicGuide||List.of("/", "/style.css", "/app.js", "/workspace.js", "/react-runtime.js", "/qualivern-hero.jpg","/favicon.svg","/robots.txt","/sitemap.xml").contains(path));
                // Only browser document requests receive the branded 404 shell. API routes
                // keep their existing authentication and response semantics.
                String accept = exchange.getRequestHeaders().getFirst("Accept");
                if (method.equals("GET") && !asset && !List.of("/workspace", "/history", "/career").contains(path)
                        && accept != null && accept.contains("text/html")) {
                    send(exchange, 404, "text/html", page);
                    return;
                }
                String owner = asset ? "" : currentOwner(exchange);
                if (!asset && owner.isEmpty()) {
                    send(exchange, 401, "text/plain", "Sign in to use the workspace.");
                    return;
                }
                if (method.equals("GET")) {
                    switch (path) {
                        case "/" -> servePublicPage(exchange,"home");
                        case "/robots.txt", "/sitemap.xml" -> {
                            Path file=webDirectory.resolve("public").resolve(path.substring(1));
                            if(Files.isRegularFile(file))serveAsset(exchange,"/public"+path);
                            else send(exchange,404,"text/plain","Build the public pages first.");
                        }
                        case "/style.css", "/app.js", "/workspace.js", "/react-runtime.js", "/qualivern-hero.jpg", "/favicon.svg" ->
                            serveAsset(exchange, path);
                        case "/workspace" -> send(exchange, 200, "application/json", json(store.workspaceSummary(owner)));
                        case "/history" -> send(exchange, 200, "application/json", json(store.getMatchHistory(owner)));
                        case "/career" -> send(exchange, 200, "application/json", careerRecords(owner,exchange.getRequestURI().getRawQuery()));
                        case "/career-export" -> send(exchange,200,"application/json",store.exportCareerData(owner));
                        default -> {if(publicGuide)servePublicPage(exchange,path.substring(1));else send(exchange, 404, "text/plain", "Page not found.");}
                    }
                } else if (post) {
                    // Serialize protected mutations per owner on this instance. In particular,
                    // deletion must not race an active analysis that could recreate records.
                    if(!path.equals("/resume-preview")){
                        if(!activeMutations.add(owner)){exchange.getResponseHeaders().set("Retry-After","5");send(exchange,409,"text/plain","Another request is still working in your account. Wait and check saved results before retrying.");return;}
                        mutationOwner=owner;
                    }
                    if(deployment.publicMode()&&HEAVY.contains(path)){if(!heavyRequests.tryAcquire()){exchange.getResponseHeaders().set("Retry-After","15");send(exchange,429,"text/plain","Analysis capacity is busy. Try again shortly.");return;}heavy=true;}
                    switch (path) {
                        case "/extract" -> extract(exchange);
                        case "/ats-file" -> atsFile(owner,exchange);
                        case "/ats-text" -> send(exchange,200,"application/json",atsText(owner,readForm(exchange)));
                        case "/job-import" -> send(exchange, 200, "application/json", CareerAI.encode(JobImport.fetch(required(readForm(exchange),"url","Job URL",2000))));
                        case "/resume-preview" -> {var f=readForm(exchange);var resume=store.findResume(owner,savedId(required(f,"saved","Resume",12)),extractor);if(resume==null)throw new IllegalArgumentException("Choose a saved resume.");send(exchange,200,"application/json",CareerAI.encode(Map.of("name",resume.getCandidateName(),"text",resume.getResumeText())));}
                        case "/resume-save" -> {var form=readForm(exchange);form.put("save","yes");send(exchange,200,"application/json",CareerAI.encode(Map.of("id",selectResume(owner,form).getResumeId())));}
                        case "/resume-rename" -> {var form=readForm(exchange);store.renameResume(owner,savedId(required(form,"id","Resume",12)),required(form,"name","Resume name",120));send(exchange,200,"application/json","{\"ok\":true}");}
                        case "/resume-delete", "/job-delete", "/analysis-delete", "/history-delete" -> {
                            var form=readForm(exchange);
                            if(!"DELETE".equals(form.get("confirmation")))throw new IllegalArgumentException("Confirm deletion first.");
                            if(path.equals("/resume-delete"))store.deleteResume(owner,savedId(required(form,"id","Resume",12)));
                            else if(path.equals("/job-delete"))store.deleteJob(owner,savedId(required(form,"id","Job",12)));
                            else if(path.equals("/history-delete"))store.deleteHistory(owner,savedId(required(form,"id","History entry",12)));
                            else store.deleteAnalysis(owner,required(form,"kind","Analysis type",20),required(form,"id","Analysis",80));
                            send(exchange,200,"application/json","{\"ok\":true}");
                        }
                        case "/career-profile" -> send(exchange, 200, "application/json", careerProfile(owner,readForm(exchange)));
                        case "/career-advice" -> send(exchange, 200, "application/json", careerAdvice(owner,readForm(exchange)));
                        case "/career-application" -> send(exchange, 200, "application/json", careerApplication(owner,readForm(exchange)));
                        case "/career-version" -> send(exchange, 200, "application/json", careerVersion(owner,readForm(exchange)));
                        case "/account-username" -> sendUser(exchange,store.changeHandle(owner,required(readForm(exchange),"username","Username",32)));
                        case "/career-account-delete" -> {
                            if(!required(readForm(exchange),"confirmation","Confirmation",20).equals("DELETE")) throw new IllegalArgumentException("Type DELETE to confirm."); if(localTest || !auth.canDelete()) throw new IllegalArgumentException("Account deletion requires the server-side SUPABASE_SERVICE_ROLE_KEY."); store.deleteCareerData(owner); auth.deleteAccount(owner); store.deleteIdentity(owner); sendUser(exchange,"");
                        }
                        case "/career-delete" -> {
                            if (!required(readForm(exchange),"confirmation","Confirmation",20).equals("DELETE")) throw new IllegalArgumentException("Type DELETE to confirm.");
                            store.deleteCareerData(owner); if(localTest) login.signOut(exchange); else auth.logout(exchange);
                            sendUser(exchange,"");
                        }
                        case "/match" -> send(exchange, 200, "application/json", match(owner, readForm(exchange)));
                        case "/report" -> send(exchange, 200, "text/plain", saveReport(owner, readForm(exchange)));
                        case "/jobs" -> {
                            addJob(owner, readForm(exchange));
                            send(exchange, 200, "text/plain", "Job saved.");
                        }
                        default -> send(exchange, 404, "text/plain", "Page not found.");
                    }
                } else {
                    send(exchange, 405, "text/plain", "Use the application to submit this request.");
                }
            } catch (IllegalArgumentException error) {
                send(exchange, 400, "text/plain", error.getMessage());
            } catch (SQLException error) {
                System.err.println("Supabase PostgreSQL error: " + error.getSQLState() + " (" + error.getErrorCode() + ")");
                send(exchange, 500, "text/plain", "Could not access the database. Check your Supabase connection and try again.");
            } catch (IOException error) {
                System.err.println("Request I/O failure: " + error.getClass().getSimpleName());
                send(exchange, 500, "text/plain", "Could not read or write a local file. Check the project folder.");
            } catch (RuntimeException error) {
                System.err.println("Unexpected request error: " + error.getClass().getSimpleName());
                send(exchange, 500, "text/plain", "Something went wrong. Please try again.");
            } finally {if(heavy)heavyRequests.release();if(mutationOwner!=null)activeMutations.remove(mutationOwner);}
        }
    }

    private String currentOwner(HttpExchange exchange) throws SQLException { return localTest ? login.currentUser(exchange) : auth.current(exchange); }
    private void sendUser(HttpExchange exchange, String username) throws IOException {
        send(exchange, 200, "application/json", json(Map.of("username", username)));
    }
    private void servePublicPage(HttpExchange exchange,String slug)throws IOException{
        // Only fixed allowlisted slugs are passed here. Never resolve arbitrary user input.
        Path html=webDirectory.resolve("public").resolve(slug+".html");
        if(!Boolean.parseBoolean(System.getenv().getOrDefault("CAREER_DEV_MODE","false"))&&Files.isRegularFile(html))serveAsset(exchange,"/public/"+slug+".html");
        else send(exchange,200,"text/html",page);
    }

    private void extract(HttpExchange exchange) throws IOException {
        byte[] bytes = readBody(exchange, ResumeFileReader.MAX_BYTES);
        String format = exchange.getRequestURI().getRawQuery();
        if (!"pdf".equals(format) && !"docx".equals(format)) {
            throw new IllegalArgumentException("Choose a PDF or DOCX file.");
        }
        String extracted;
        try {
            extracted = files.read(bytes, format);
        } catch (IOException | RuntimeException error) {
            String message = error.getMessage();
            String readable = message != null && (message.startsWith("No ")
                    || message.startsWith("Choose ") || message.startsWith("Use ")
                    || message.startsWith("The Word") || message.startsWith("The extracted"))
                    ? message : "Could not read this file. Try another PDF or DOCX, or paste the text.";
            send(exchange, 422, "text/plain", readable);
            return;
        }
        send(exchange, 200, "text/plain", extracted);
    }

    /** Raw documents are processed in memory; only the diagnostic report is persisted. */
    private void atsFile(String owner,HttpExchange exchange)throws IOException,SQLException{
        String format=exchange.getRequestURI().getRawQuery();
        if(!"pdf".equals(format)&&!"docx".equals(format))throw new IllegalArgumentException("Choose a PDF or DOCX file.");
        byte[] bytes=readBody(exchange,ResumeFileReader.MAX_BYTES);
        AtsChecker.Result result;
        try{result=ats.file(bytes,format);}
        catch(IOException|RuntimeException error){send(exchange,422,"text/plain","The document could not be inspected. Choose a valid, unlocked PDF or DOCX up to 5 MB and 50 PDF pages.");return;}
        send(exchange,200,"application/json",saveAts(owner,result,format.toUpperCase(java.util.Locale.ROOT)+" upload",null));
    }

    private String atsText(String owner,Map<String,String> form)throws SQLException{
        String saved=form.getOrDefault("saved","");
        if(!saved.isEmpty()){
            Resume resume=store.findResume(owner,savedId(saved),extractor);
            if(resume==null)throw new IllegalArgumentException("Choose a saved resume.");
            return saveAts(owner,ats.text(resume.getResumeText()),resume.getCandidateName(),resume.getResumeId());
        }
        return saveAts(owner,ats.text(required(form,"text","Resume text",100000)),"Pasted resume",null);
    }

    private String saveAts(String owner,AtsChecker.Result result,String label,Integer resumeId)throws SQLException{
        var full=(com.fasterxml.jackson.databind.node.ObjectNode)CareerAI.JSON.valueToTree(result);
        full.put("label",label);
        if(resumeId!=null) full.put("resumeId",resumeId);
        var archive=full.deepCopy();
        archive.remove("preview"); // Do not retain raw text from the ATS upload in its diagnostics.
        String id=java.util.UUID.randomUUID().toString();
        full.put("id",id);
        store.saveCareerRecord(owner,"ats",id,archive.toString());
        return full.toString();
    }
    private void addJob(String owner, Map<String, String> form) throws SQLException {
        String title = required(form, "title", "Job title", 120);
        String company = required(form, "company", "Company", 120);
        String description = required(form, "description", "Job description", 20_000);
        String url = JobImport.validateLink(form.getOrDefault("url","").strip());
        String location = form.getOrDefault("location","").strip(), type = form.getOrDefault("employmentType","").strip();
        if(location.length()>200 || type.length()>100) throw new IllegalArgumentException("Location or employment type is too long.");
        Job job = new Job(0,title,company,description,new java.util.HashSet<>());
        store.insertJob(owner,job,url,location,type);
    }

    private String match(String owner, Map<String, String> form) throws SQLException {
        String jobId = form.getOrDefault("job", "");
        List<Job> jobs = jobId.isEmpty() && !form.containsKey("jobIds") ? store.getJobs(owner) : List.of();
        if (jobs.isEmpty() && jobId.isEmpty() && !form.containsKey("jobIds")) {
            throw new IllegalArgumentException("Add a job before comparing your resume.");
        }
        Job selectedJob = null;
        if (!jobId.isEmpty()) {
            selectedJob = store.findJob(owner, savedId(jobId));
            if (selectedJob == null) {
                throw new IllegalArgumentException("Choose a saved job.");
            }
        }

        boolean shouldSave = "yes".equals(form.get("save")) && form.getOrDefault("saved","").isEmpty();
        Map<String,String> selection=new HashMap<>(form);
        if(shouldSave)selection.remove("save");
        Resume resume = selectResume(owner, selection);
        List<Job> targets = selectedJob == null ? jobs : List.of(selectedJob);
        if(form.containsKey("jobIds")){
            String[] ids=required(form,"jobIds","Selected jobs",150).split(",");
            if(ids.length>10)throw new IllegalArgumentException("Choose up to 10 jobs.");
            targets=new ArrayList<>();
            var seen=new java.util.HashSet<Integer>();
            for(String id:ids){int parsed=savedId(id); Job j=store.findJob(owner,parsed);if(j==null||!seen.add(parsed))throw new IllegalArgumentException("Choose valid distinct saved jobs.");targets.add(j);}
        }
        if(targets.size()>10) throw new IllegalArgumentException("Compare up to 10 saved jobs at once. Choose one job to analyze individually.");
        var profile = ai.profile(owner,resume.getResumeText());
        var skills = new TreeSet<String>();
        for(var entry:profile.path("entries")) if(entry.path("category").asText().equals("skill")) skills.add(entry.path("label").asText());
        var output = new ArrayList<Map<String,Object>>();
        var history = new ArrayList<MatchResult>();
        for(Job job:targets){
            var requirements=ai.requirements(owner,job.getJobDescription());
            var analysis=ai.match(owner,resume.getResumeText(),profile,job.getJobDescription(),requirements);
            var row=new HashMap<String,Object>(store.jobMetadata(owner,job.getJobId()));
            var matched=new TreeSet<String>();var missing=new TreeSet<String>();var labels=new java.util.HashSet<String>();
            for(var requirement:analysis.path("requirements")){
                String label=requirement.path("label").asText(); labels.add(label);
                if(requirement.path("status").asText().equals("exact"))matched.add(label);else missing.add(label);
            }
            Double score=analysis.path("score").isNull()?null:analysis.path("score").asDouble();
            row.put("jobId",job.getJobId());row.put("title",job.getJobTitle());row.put("company",job.getCompanyName());
            row.put("score",MatchResult.formatPercentage(score));row.put("progress",score==null?-1:score);
            row.put("requiredCount",labels.size());row.put("matched",matched);row.put("missing",missing);
            row.put("recommendation","Review unverified and contradicted mandatory requirements first. This is evidence-based alignment, not a hiring or ATS prediction.");
            row.put("intelligence",analysis);
            StringBuilder report=new StringBuilder(job.getJobTitle()+" | "+job.getCompanyName()+"\nCompatibility: "+row.get("score")+"\nNot a hiring or ATS probability.\n");
            for(var requirement:analysis.path("requirements"))report.append("\n").append(requirement.path("label").asText()).append(" [").append(requirement.path("priority").asText()).append(" / ").append(requirement.path("status").asText()).append("]\nJob evidence: ").append(requirement.path("requirementEvidence").asText()).append("\nResume evidence: ").append(requirement.path("evidence").asText()).append("\n").append(requirement.path("reason").asText()).append("\nNext step: ").append(requirement.path("nextStep").asText()).append("\n");
            row.put("report",report.toString()); output.add(row);
            job.setRequiredSkills(labels); history.add(new MatchResult(job,resume,matched,missing,score));
        }
        output.sort(java.util.Comparator.comparingDouble(r->-((Number)r.get("progress")).doubleValue()));
        String analysisKey=java.util.UUID.randomUUID().toString();
        if(shouldSave)store.saveResume(owner,resume);
        var result=Map.of("resumeId",resume.getResumeId(),"name",resume.getCandidateName(),"skills",skills,"profile",profile,"matches",output,"previewText",resume.getResumeText());
        var archive=new HashMap<String,Object>(result); archive.remove("previewText"); archive.remove("profile"); store.saveMatches(owner,history,analysisKey,CareerAI.encode(archive));
        return CareerAI.encode(result);
    }

    private Resume selectResume(String owner, Map<String, String> form) throws SQLException {
        if (form.containsKey("save") && !"yes".equals(form.get("save"))) {
            throw new IllegalArgumentException("Choose a valid resume saving option.");
        }
        String saved = form.getOrDefault("saved", "");
        if (!saved.isEmpty()) {
            Resume resume = store.findResume(owner, savedId(saved), extractor);
            if (resume == null) {
                throw new IllegalArgumentException("Choose a saved resume.");
            }
            return resume;
        }
        String name = required(form, "name", "Candidate name", 120);
        String text = required(form, "resume", "Resume text", 100_000);
        Resume resume = new Resume(0, name, text, new java.util.HashSet<>());
        if ("yes".equals(form.get("save"))) {
            store.saveResume(owner, resume);
        }
        return resume;
    }

    private String saveReport(String owner, Map<String, String> form) throws SQLException {
        return "Saved to Supabase: " + reports.exportStandalone(owner, required(form, "report", "Report", 180_000));
    }

    private String careerRecords(String owner,String query) throws SQLException {
        Map<String,String> kinds=Map.of("profile","profile","applications","application","matches","match","advice","advice","versions","version","ats","ats");
        if(query==null||query.isBlank())return CareerAI.encode(store.careerRecordsBatch(owner,kinds));
        var chosen=new java.util.LinkedHashMap<String,String>();
        for(String name:query.split(",")){if(!kinds.containsKey(name))throw new IllegalArgumentException("Unknown career record type.");chosen.put(name,kinds.get(name));}
        return CareerAI.encode(store.careerRecordsBatch(owner,chosen));
    }
    private String careerProfile(String owner, Map<String,String> form) throws SQLException {
        if(form.containsKey("profile")){
            String value=required(form,"profile","Professional profile",50000);
            store.saveCareerRecord(owner,"profile","current",CareerAI.encode(Map.of("text",value)));
            return CareerAI.encode(Map.of("text",value));
        }
        Resume resume=selectResume(owner,form);
        return CareerAI.encode(ai.profile(owner,resume.getResumeText()));
    }
    private String careerApplication(String owner,Map<String,String> form) throws SQLException {
        int id=savedId(required(form,"job","Job",12));
        Job job=store.findJob(owner,id);if(job==null)throw new IllegalArgumentException("Choose a saved job.");
        String stage=required(form,"stage","Stage",40);
        if(!List.of("Saved","Preparing","Applied","Interview Scheduled","Offer Received","Rejected","Withdrawn").contains(stage))throw new IllegalArgumentException("Choose a valid application stage.");
        String notes=form.getOrDefault("notes",""),deadline=form.getOrDefault("deadline",""),followup=form.getOrDefault("followup","");
        if(notes.length()>10000)throw new IllegalArgumentException("Notes are too long.");
        for(String date:List.of(deadline,followup))if(!date.isBlank())try{java.time.LocalDate.parse(date);}catch(Exception e){throw new IllegalArgumentException("Choose a valid date.");}
        String resume=form.getOrDefault("resumeId","");
        if(!resume.isBlank()&&store.findResume(owner,savedId(resume),extractor)==null)throw new IllegalArgumentException("Choose a saved resume.");
        var data=new HashMap<String,Object>(store.jobMetadata(owner,id));
        data.putAll(Map.of("jobId",id,"title",job.getJobTitle(),"company",job.getCompanyName(),"stage",stage,"notes",notes,"deadline",deadline,"followup",followup,"resumeId",resume));
        store.saveCareerRecord(owner,"application",String.valueOf(id),CareerAI.encode(data));
        return CareerAI.encode(data);
    }
    private String careerVersion(String owner,Map<String,String> form) throws SQLException {
        int id=savedId(required(form,"resumeId","Original resume",12));
        Resume original=store.findResume(owner,id,extractor);
        if(original==null)throw new IllegalArgumentException("Choose an original saved resume.");
        String text=required(form,"text","Resume version",100000);
        String name=required(form,"name","Version name",120);
        Resume version=new Resume(0,name,text,new java.util.HashSet<>());
        store.saveResume(owner,version);
        var result=Map.of("originalId",id,"id",version.getResumeId(),"name",name,"text",text);
        store.saveCareerRecord(owner,"version",String.valueOf(version.getResumeId()),CareerAI.encode(result));
        return CareerAI.encode(result);
    }
    private String careerAdvice(String owner,Map<String,String> form) throws SQLException {
        String mode=required(form,"mode","Career tool",30);
        Resume resume=store.findResume(owner,savedId(required(form,"resumeId","Resume",12)),extractor);
        Job job=store.findJob(owner,savedId(required(form,"jobId","Job",12)));
        if(resume==null||job==null)throw new IllegalArgumentException("Choose a saved resume and job.");
        String question=form.getOrDefault("question","");
        if(question.length()>12000)throw new IllegalArgumentException("Question or answer is too long.");
        String operation=switch(mode){
            case "gap" -> "List skill and qualification gaps, importance, current related skills, learning resource search terms (no invented URLs), practical project, and learning priority.";
            case "roadmap" -> "Build prioritized stages of career development, with realistic deliverables, learning search terms and verification milestones. Do not invent timelines.";
            case "interview" -> "Generate tailored technical, behavioral, project-specific and situational questions with model-answer guidance. If an answer is submitted in question, give specific constructive feedback and identify unsupported claims.";
            case "copilot" -> "Answer the user's question specifically, referencing the resume and job; say when evidence is insufficient.";
            case "tailor" -> "Suggest individual job-relevant resume edits. Each original must be a verbatim resume excerpt, replacement must preserve every fact, and reason must explain relevance. Do not manufacture experience, credentials or skills. Return {edits:[{original,replacement,reason}]} maximum 20.";
            default -> throw new IllegalArgumentException("Unknown career tool.");
        };
        var input=new HashMap<String,Object>(Map.of("resume",resume.getResumeText(),"job",job.getJobDescription(),"question",question,"verifiedProfile",store.careerRecords(owner,"profile")));
        if(mode.equals("copilot")){
            var recent=new ArrayList<Map<String,Object>>();
            for(var run:store.careerRecords(owner,"match")){
                for(var m:run.path("data").path("matches")){
                    if(recent.size()>=15)break;
                    recent.add(Map.of("title",m.path("title").asText(),"company",m.path("company").asText(),"score",m.path("score").asText(),"mandatoryConfirmed",m.path("intelligence").path("mandatoryConfirmed").asInt(),"mandatoryTotal",m.path("intelligence").path("mandatoryTotal").asInt(),"resume",run.path("data").path("name").asText()));
                }
                if(recent.size()>=15)break;
            }
            input.put("recentAnalyses",recent);
        }
        var result=ai.ask(owner,operation+(mode.equals("tailor")?"":" Return {items:[{title,detail,evidence}]} maximum 20. Evidence is a verbatim excerpt from resume or job, or empty if not available."),input,n->{
            for(var item:CareerAI.array(n,mode.equals("tailor")?"edits":"items",20)){
                if(mode.equals("tailor")){
                    String original=CareerAI.string(item,"original",4000),replacement=CareerAI.string(item,"replacement",4000);
                    if(!CareerAI.grounded(resume.getResumeText(),original)||replacement.isBlank()||!CareerAI.preservesNumericEvidence(original,replacement)||CareerAI.string(item,"reason",1500).isBlank())throw new IllegalArgumentException("AI proposed an unsupported edit or new numeric claim. Retry or edit your resume manually.");
                }else{
                    String evidence=CareerAI.string(item,"evidence",1500);
                    if(CareerAI.string(item,"title",250).isBlank()||CareerAI.string(item,"detail",4000).isBlank()||(!evidence.isBlank()&&!CareerAI.grounded(resume.getResumeText(),evidence)&&!CareerAI.grounded(job.getJobDescription(),evidence)))throw new IllegalArgumentException("AI returned unsupported advice. Retry.");
                }
            }
        });
        var record=Map.of("mode",mode,"resumeId",resume.getResumeId(),"jobId",job.getJobId(),"question",question,"result",result);
        store.saveCareerRecord(owner,"advice",java.util.UUID.randomUUID().toString(),CareerAI.encode(record));
        var response=CareerAI.JSON.createObjectNode();response.set("result",result);if(mode.equals("tailor"))response.put("original",resume.getResumeText());
        return response.toString();
    }

    static int savedId(String value) {
        try {
            int id = Integer.parseInt(value);
            // Web requests use the exact decimal IDs shown in the saved lists.
            return id > 0 && Integer.toString(id).equals(value) ? id : 0;
        } catch (NumberFormatException error) {
            return 0;
        }
    }

    private Map<String, String> readForm(HttpExchange exchange) throws IOException {
        return parseForm(new String(readBody(exchange, 1_500_000), StandardCharsets.UTF_8));
    }

    static Map<String, String> parseForm(String body) {
        Map<String, String> form = new HashMap<>();
        if (body.isEmpty()) return form;
        for (String field : body.split("&", -1)) {
            String[] pair = field.split("=", 2);
            if (pair.length != 2 || pair[0].isEmpty()) {
                throw new IllegalArgumentException("Malformed form submission.");
            }
            String key;
            String value;
            try {
                key = URLDecoder.decode(pair[0], StandardCharsets.UTF_8);
                value = URLDecoder.decode(pair[1], StandardCharsets.UTF_8);
            } catch (IllegalArgumentException error) {
                throw new IllegalArgumentException("Malformed form encoding.", error);
            }
            if (key.isBlank() || form.putIfAbsent(key, value) != null) {
                throw new IllegalArgumentException("Invalid or duplicate form field.");
            }
        }
        return form;
    }

    private byte[] readBody(HttpExchange exchange, int maximum) throws IOException {
        byte[] bytes = exchange.getRequestBody().readNBytes(maximum + 1);
        if (bytes.length > maximum) {
            throw new IllegalArgumentException("This upload or form is too large.");
        }
        return bytes;
    }

    static String required(Map<String, String> form, String field, String label, int max) {
        String value = form.getOrDefault(field, "").strip();
        if (value.isEmpty() || value.length() > max) {
            throw new IllegalArgumentException(label + " must contain 1 to " + max + " characters.");
        }
        return value;
    }

    // These response shapes use strings, numbers, lists and objects only.
    static String json(Object value) {
        if (value instanceof Number number) {
            return number.toString();
        }
        if (value instanceof Map<?, ?> map) {
            StringJoiner object = new StringJoiner(",", "{", "}");
            map.forEach((key, item) -> object.add(json(key) + ":" + json(item)));
            return object.toString();
        }
        if (value instanceof Iterable<?> list) {
            StringJoiner array = new StringJoiner(",", "[", "]");
            list.forEach(item -> array.add(json(item)));
            return array.toString();
        }
        StringBuilder quoted = new StringBuilder("\"");
        for (char ch : value.toString().toCharArray()) {
            if (ch == '"' || ch == '\\') {
                quoted.append('\\').append(ch);
            } else if (ch < 32) {
                quoted.append(String.format("\\u%04x", (int) ch));
            } else {
                quoted.append(ch);
            }
        }
        return quoted.append('"').toString();
    }

    // Only paths from the public asset allowlist reach this cache.
    private record Asset(long modified, long size, byte[] raw, byte[] compressed, String tag) {}
    private final java.util.Map<String, Asset> assets = new java.util.HashMap<>();

    private synchronized Asset loadAsset(String path) throws IOException {
        Path file = webDirectory.resolve(path.substring(1));
        Asset previous = assets.get(path);
        if (previous != null && deployment.publicMode()) return previous;
        long modified = Files.getLastModifiedTime(file).toMillis();
        long size = Files.size(file);
        if (previous != null && previous.modified()==modified && previous.size()==size) return previous;
        byte[] raw = Files.readAllBytes(file);
        byte[] compressed = null;
        if (!path.endsWith(".jpg")) {
            var buffer = new java.io.ByteArrayOutputStream();
            try (var gzip = new java.util.zip.GZIPOutputStream(buffer)) { gzip.write(raw); }
            compressed = buffer.toByteArray();
        }
        var crc = new java.util.zip.CRC32();
        crc.update(raw);
        Asset asset = new Asset(modified,size,raw,compressed,"W/\"" + crc.getValue() + "-" + size + "\"");
        assets.put(path, asset);
        return asset;
    }

    private void serveAsset(HttpExchange exchange, String path) throws IOException {
        Asset asset = loadAsset(path);
        var headers = exchange.getResponseHeaders();
        headers.set("ETag",asset.tag());
        headers.set("Vary","Accept-Encoding");
        String cache = "public, no-cache";
        if (asset.tag().equals(exchange.getRequestHeaders().getFirst("If-None-Match"))) {
            headers.set("Cache-Control",cache);
            exchange.sendResponseHeaders(304,-1);
            return;
        }
        String encoding = exchange.getRequestHeaders().getFirst("Accept-Encoding");
        boolean gzip = asset.compressed()!=null && encoding!=null &&
            java.util.Arrays.stream(encoding.split(",")).anyMatch(token -> token.trim().equalsIgnoreCase("gzip"));
        if (gzip) headers.set("Content-Encoding","gzip");
        String type = path.endsWith(".jpg") ? "image/jpeg" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".css") ? "text/css" : path.endsWith(".html") ? "text/html; charset=utf-8" : path.endsWith(".xml") ? "application/xml; charset=utf-8" : path.endsWith(".txt") ? "text/plain; charset=utf-8" : "text/javascript";
        sendBytes(exchange,200,type,gzip ? asset.compressed() : asset.raw(),cache);
    }

    private void send(HttpExchange exchange, int status, String type, String content) throws IOException {
        sendBytes(exchange, status, type + "; charset=utf-8", content.getBytes(StandardCharsets.UTF_8), "no-store");
    }

    private void sendBytes(HttpExchange exchange, int status, String type, byte[] bytes, String cacheControl) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.getResponseHeaders().set("Cache-Control", cacheControl);
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy","no-referrer");
        exchange.getResponseHeaders().set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
        if(deployment.publicMode())exchange.getResponseHeaders().set("Strict-Transport-Security","max-age=31536000");
        exchange.getResponseHeaders().set("Content-Security-Policy",
                "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
        if (!type.startsWith("text/html")) exchange.getResponseHeaders().set("X-Robots-Tag","noindex");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }
}
