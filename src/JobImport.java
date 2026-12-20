import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.io.*;
import java.util.*;
import com.fasterxml.jackson.databind.JsonNode;
import javax.swing.text.html.HTMLEditorKit;
import javax.swing.text.html.parser.ParserDelegator;

final class JobImport {
    record Target(URI api, String platform, String board) {}
    static Target target(String raw) {
        URI u;
        try { u=URI.create(raw.strip()); } catch(Exception e) { throw new IllegalArgumentException("Enter a valid HTTPS job listing URL."); }
        if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost()==null || u.getUserInfo()!=null || u.getPort()!=-1)
            throw new IllegalArgumentException("Enter a public HTTPS job listing URL.");
        String host=u.getHost().toLowerCase(Locale.ROOT);
        String[] p=u.getPath().split("/");
        if (Set.of("boards.greenhouse.io","job-boards.greenhouse.io").contains(host) && p.length==4 && p[1].matches("[A-Za-z0-9_-]{1,100}") && p[2].equals("jobs") && p[3].matches("[0-9]{1,20}"))
            return new Target(URI.create("https://boards-api.greenhouse.io/v1/boards/"+p[1]+"/jobs/"+p[3]),"Greenhouse",p[1]);
        if (Set.of("jobs.lever.co","jobs.eu.lever.co").contains(host) && p.length==3 && p[1].matches("[A-Za-z0-9_-]{1,100}") && p[2].matches("[0-9a-fA-F-]{36}"))
            return new Target(URI.create("https://"+(host.equals("jobs.eu.lever.co")?"api.eu.lever.co":"api.lever.co")+"/v0/postings/"+p[1]+"/"+p[2]+"?mode=json"),"Lever",p[1]);
        throw new IllegalArgumentException("Direct import is available for public Greenhouse and Lever listings. For this website, paste the description or upload a PDF/DOCX. Your original link can still be saved.");
    }
    static String htmlText(String html) throws IOException {
        StringBuilder out=new StringBuilder();
        new ParserDelegator().parse(new StringReader(html), new HTMLEditorKit.ParserCallback(){
            public void handleText(char[] text,int pos){out.append(text).append(' ');}
            public void handleEndTag(javax.swing.text.html.HTML.Tag t,int pos){if(t==javax.swing.text.html.HTML.Tag.P||t==javax.swing.text.html.HTML.Tag.LI)out.append('\n');}
            public void handleSimpleTag(javax.swing.text.html.HTML.Tag t,javax.swing.text.MutableAttributeSet a,int pos){if(t==javax.swing.text.html.HTML.Tag.BR)out.append('\n');}
        },true);
        return out.toString().strip();
    }
    static JsonNode get(URI uri) throws IOException,InterruptedException {
        var r=CareerAI.http().send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(15)).header("Accept","application/json").GET().build(),HttpResponse.BodyHandlers.ofInputStream());
        try(InputStream in=r.body()){
            if(r.statusCode()!=200)throw new IOException("Listing unavailable");
            byte[] bytes=in.readNBytes(1_000_001);if(bytes.length>1_000_000)throw new IOException("Listing too large");
            JsonNode result=CareerAI.JSON.readTree(bytes);
            if(result==null||!result.isObject())throw new IOException("Unexpected listing response");
            return result;
        }
    }
    static Map<String,String> fetch(String raw) {
        Target t=target(raw);
        try {
            JsonNode j=get(t.api());
            String title, company="", description,location,type="";
            if(t.platform().equals("Greenhouse")){
                title=j.path("title").asText();description=htmlText(j.path("content").asText());location=j.path("location").path("name").asText();
                try{company=get(URI.create("https://boards-api.greenhouse.io/v1/boards/"+t.board())).path("name").asText();}catch(IOException ignored){}
            }else{
                title=j.path("text").asText();description=j.path("descriptionPlain").asText();
                for(JsonNode list:j.path("lists"))description+="\n"+list.path("text").asText()+"\n"+htmlText(list.path("content").asText());
                description+="\n"+j.path("additionalPlain").asText();
                location=j.path("categories").path("location").asText();type=j.path("categories").path("commitment").asText();
            }
            if(title.isBlank()||description.isBlank()||description.length()>20000)throw new IOException("Job text unavailable or too long");
            return Map.of("title",title,"company",company,"description",description,"location",location,"employmentType",type,"url",raw.strip());
        }catch(InterruptedException e){Thread.currentThread().interrupt();throw new IllegalArgumentException("Import interrupted. Paste the listing instead.");}
        catch(IOException e){throw new IllegalArgumentException("Public listing could not be imported. Paste the job description or upload the document.");}
    }
    static String validateLink(String raw) {
        if(raw.isBlank())return "";
        URI uri;
        try{uri=URI.create(raw);}catch(Exception e){throw new IllegalArgumentException("Invalid original listing URL.");}
        if(raw.length()>2000||!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null)throw new IllegalArgumentException("Use an HTTPS listing URL.");
        return raw;
    }
}
