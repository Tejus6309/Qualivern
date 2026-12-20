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
    String authenticate(HttpExchange exchange,String identifier,String signupEmail,String password,boolean register)throws java.sql.SQLException{
        String requested="", email=identifier.strip();
        DatabaseManager.AuthIdentity lookup=null;
        if(register){
            requested=Usernames.normalize(identifier);
            email=signupEmail.strip();
            if(store.findAuthIdentity(requested)!=null)throw new IllegalArgumentException("That username is already taken. Choose another.");
        }else if(!email.contains("@")){
            String handle=Usernames.preferred(email);
            if(handle.isEmpty()||(lookup=store.findAuthIdentity(handle))==null)return "";
            email=lookup.email();
        }
        if(email.length()>254||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new IllegalArgumentException("Enter a valid email address.");
        if(password.length()<8||password.length()>128||password.isBlank())throw new IllegalArgumentException("Use a password with 8 to 128 characters.");
        Map<String,Object> payload=new HashMap<>();payload.put("email",email);payload.put("password",password);
        if(register)payload.put("data",Map.of("qualivern_username",requested));
        Response response=request("POST",register?"signup":"token?grant_type=password","",key,payload);
        if(response.status==429)throw new IllegalArgumentException("Too many authentication attempts. Wait before retrying.");
        if(response.status>=400){if(register)throw new IllegalArgumentException("Could not create account. Check the email, password and Supabase Auth settings.");return "";}
        String token=response.body.path("access_token").asText();
        if(token.isBlank()){
            if(!register)return "";
            // A confirmed duplicate signup may return an obfuscated user. Reserve a name only
            // for an actual provider identity with matching signup metadata and an identity entry.
            JsonNode pending=response.body.hasNonNull("user")?response.body.path("user"):response.body;
            JsonNode identities=pending.path("identities");
            if(identities.isArray()&&!identities.isEmpty()&&pending.path("email").asText().equalsIgnoreCase(email)
                    &&requested.equals(Usernames.preferred(pending.path("user_metadata").path("qualivern_username").asText()))){
                String candidateOwner=owner(pending);
                store.ensureAuthIdentity(candidateOwner,pending.path("email").asText());
                store.claimHandle(candidateOwner,requested);
            }
            throw new IllegalArgumentException("Check your email to confirm your account, then sign in with your username or email. If your username does not work yet, sign in with your email first.");
        }
        if(!token.matches("[A-Za-z0-9_.-]{20,3800}"))throw new IllegalArgumentException("Invalid authentication token.");
        JsonNode user=response.body.path("user");String owner=owner(user);
        // A username is only an email lookup. The authenticated Supabase identity must be
        // the exact owner associated with that name before a session can be created.
        if(lookup!=null&&!lookup.owner().equals(owner))return "";
        String verifiedEmail=user.path("email").asText(email);
        store.ensureAuthIdentity(owner,verifiedEmail);
        String preferred=register?requested:user.path("user_metadata").path("qualivern_username").asText("");
        store.ensureHandle(owner,verifiedEmail,preferred);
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
    private static String recoveryEmail(String value){
        String email=value.strip();
        if(email.length()>254||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new IllegalArgumentException("Enter a valid email address.");
        return email;
    }
    void recover(String email,boolean resend){
        email=recoveryEmail(email);
        Response r=request("POST",resend?"resend":"recover","",key,resend?Map.of("email",email,"type","signup"):Map.of("email",email));
        if(r.status==429)throw new IllegalArgumentException("Too many email requests. Try again later.");
        if(r.status>=500)throw new IllegalArgumentException("Email delivery is temporarily unavailable. Try again later.");
        // Do not disclose whether the supplied address belongs to an existing account.
    }
    void resetPassword(HttpExchange exchange,String email,String code,String password){
        email=recoveryEmail(email);
        if(!code.matches("[0-9]{6,10}"))throw new IllegalArgumentException("Enter the recovery code from your email.");
        if(password.length()<8||password.length()>128||password.isBlank())throw new IllegalArgumentException("Use a password with 8 to 128 characters.");
        // The provider verifies the single-use recovery OTP, not an arbitrary access token.
        // Neither the provider token nor the new password is persisted by this application.
        Response verified=request("POST","verify","",key,Map.of("email",email,"token",code,"type","recovery"));
        if(verified.status==429)throw new IllegalArgumentException("Too many recovery attempts. Wait before trying again.");
        if(verified.status>=500)throw new IllegalArgumentException("Account recovery is temporarily unavailable. Try again later.");
        String token=verified.body.path("access_token").asText();
        if(verified.status>=400||!token.matches("[A-Za-z0-9_.-]{20,3800}"))throw new IllegalArgumentException("The recovery code is invalid or expired. Request another code.");
        Response updated=request("PUT","user",token,key,Map.of("password",password));
        if(updated.status>=400)throw new IllegalArgumentException("Password could not be changed. Request a new code and choose a different password.");
        try{request("POST","logout?scope=global",token,key,null);}
        catch(IllegalArgumentException ignored){System.err.println("Password reset succeeded but provider session revocation could not be confirmed.");}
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

