import com.fasterxml.jackson.databind.JsonNode;
import com.sun.net.httpserver.HttpExchange;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

final class SupabaseAuth {
    private static final String COOKIE="career_access";
    private final String url=System.getenv().getOrDefault("SUPABASE_URL","");
    private final String key=System.getenv().getOrDefault("SUPABASE_PUBLISHABLE_KEY","");
    private final String service=System.getenv().getOrDefault("SUPABASE_SERVICE_ROLE_KEY","");
    private final DatabaseManager store; private final boolean secureCookies;
    SupabaseAuth(DatabaseManager store,boolean secureCookies){this.store=store;this.secureCookies=secureCookies;}
    private record Response(int status,JsonNode body){}
    private Response request(String method,String path,String token,String apiKey,Object payload){
        if(url.isBlank()||apiKey.isBlank())throw new IllegalArgumentException("Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY on the server.");
        URI base=URI.create(url);
        if(!"https".equals(base.getScheme())||base.getHost()==null||!base.getHost().endsWith(".supabase.co")||base.getUserInfo()!=null||base.getPort()!=-1||!Set.of("","/").contains(base.getPath())||base.getQuery()!=null||base.getFragment()!=null)
            throw new IllegalArgumentException("Use your HTTPS Supabase project URL.");
        try{
            var builder=HttpRequest.newBuilder(URI.create(url.replaceAll("/+$","")+"/auth/v1/"+path)).timeout(Duration.ofSeconds(15)).header("apikey",apiKey);
            if(!token.isBlank())builder.header("Authorization","Bearer "+token);
            if(payload!=null)builder.header("Content-Type","application/json");
            var response=CareerAI.http().send(builder.method(method,payload==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofString(CareerAI.encode(payload))).build(),HttpResponse.BodyHandlers.ofInputStream());
            try(InputStream in=response.body()){
                byte[] bytes=in.readNBytes(500001);if(bytes.length>500000)throw new IOException("Auth response too large");
                JsonNode body=bytes.length==0?CareerAI.JSON.createObjectNode():CareerAI.JSON.readTree(bytes);
                return new Response(response.statusCode(),body);
            }
        }catch(IOException e){throw new IllegalArgumentException("Supabase authentication is unavailable. Try again.");}
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new IllegalArgumentException("Authentication interrupted.");}
    }
    String authenticate(HttpExchange exchange,String email,String password,boolean register)throws java.sql.SQLException{
        email=email.strip();
        if(email.length()>254||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new IllegalArgumentException("Enter a valid email address.");
        if(password.length()<8||password.length()>128||password.isBlank())throw new IllegalArgumentException("Use a password with 8 to 128 characters.");
        Response response=request("POST",register?"signup":"token?grant_type=password","",key,Map.of("email",email,"password",password));
        if(response.status==429)throw new IllegalArgumentException("Too many authentication attempts. Wait before retrying.");
        if(response.status>=400){if(register)throw new IllegalArgumentException("Could not create account. Check the email, password and Supabase Auth settings.");return "";}
        String token=response.body.path("access_token").asText();
        if(token.isBlank())throw new IllegalArgumentException("Check your email to confirm your account, then sign in.");
        if(!token.matches("[A-Za-z0-9_.-]{20,3800}"))throw new IllegalArgumentException("Invalid authentication token.");
        JsonNode user=response.body.path("user");String owner=owner(user);
        store.ensureAuthIdentity(owner,user.path("email").asText(email));
        int expires=Math.max(1,Math.min(response.body.path("expires_in").asInt(3600),3600));
        cookie(exchange,token,expires);
        return owner;
    }
    static String owner(JsonNode user){
        try{return UUID.fromString(user.path("id").asText()).toString().replace("-","");}
        catch(Exception e){throw new IllegalArgumentException("Invalid Supabase user identity.");}
    }
    String current(HttpExchange exchange){
        String token=token(exchange);if(token.isEmpty())return "";
        Response r=request("GET","user",token,key,null);
        if(r.status==401||r.status==403)return "";
        if(r.status!=200)throw new IllegalArgumentException("Could not verify your session. Try again.");
        return owner(r.body);
    }
    void logout(HttpExchange exchange){
        String token=token(exchange);
        try{if(!token.isEmpty())request("POST","logout?scope=local",token,key,null);}
        finally{cookie(exchange,"",0);}
    }
    boolean canDelete(){return !service.isBlank();}
    void deleteAccount(String owner){
        if(service.isBlank())throw new IllegalArgumentException("Account deletion requires the server-side SUPABASE_SERVICE_ROLE_KEY.");
        String id=UUID.fromString(owner.replaceFirst("(........)(....)(....)(....)(............)","$1-$2-$3-$4-$5")).toString();
        Response response=request("DELETE","admin/users/"+id,service,service,null);
        if(response.status>=400)throw new IllegalArgumentException("Supabase could not delete the sign-in account. Retry or contact the administrator.");
    }
    private String token(HttpExchange exchange){
        for(String header:exchange.getRequestHeaders().getOrDefault("Cookie",List.of()))for(String cookie:header.split(";")){
            String v=cookie.strip();if(v.startsWith(COOKIE+"=")){String token=v.substring(COOKIE.length()+1);if(token.matches("[A-Za-z0-9_.-]{20,3800}"))return token;}
        }
        return "";
    }
    private void cookie(HttpExchange exchange,String token,int age){
        exchange.getResponseHeaders().set("Set-Cookie",COOKIE+"="+token+"; Path=/; Max-Age="+age+"; HttpOnly; SameSite=Strict"+(secureCookies?"; Secure":""));
    }
}

