import java.util.*;
import java.util.regex.Pattern;

/** Local loopback by default; an explicit allowlist is required on public HTTPS hosts. */
final class DeploymentConfig {
    private static final Pattern DNS = Pattern.compile("(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?");
    private final boolean publicMode, secureCookies;
    private final int port;
    private final Set<String> hosts;

    private DeploymentConfig(boolean publicMode, boolean secureCookies, int port, Set<String> hosts) {
        this.publicMode=publicMode; this.secureCookies=secureCookies; this.port=port; this.hosts=Set.copyOf(hosts);
    }
    static DeploymentConfig from(Map<String,String> env,String portArgument) {
        String render=env.getOrDefault("RENDER_EXTERNAL_HOSTNAME","").strip();
        boolean publicMode=Boolean.parseBoolean(env.getOrDefault("CAREER_PUBLIC_MODE","false"))||!render.isEmpty();
        String rawPort=portArgument==null?env.getOrDefault("PORT","8080"):portArgument;
        int port;
        try{port=Integer.parseInt(rawPort);}catch(NumberFormatException e){throw new IllegalArgumentException("PORT must be a valid integer.");}
        if(port<0||port>65535||publicMode&&port==0)throw new IllegalArgumentException("PORT must be 1 to 65535 for a public service.");
        Set<String> hosts=new HashSet<>();
        if(publicMode){
            if(!render.isEmpty())hosts.add(validateHost(render));
            for(String entry:env.getOrDefault("CAREER_ALLOWED_HOSTS","").split(",")){
                if(!entry.isBlank())hosts.add(validateHost(entry.strip()));
            }
            if(hosts.isEmpty())throw new IllegalArgumentException("Public hosting requires RENDER_EXTERNAL_HOSTNAME or CAREER_ALLOWED_HOSTS.");
            if(!env.getOrDefault("SUPABASE_DB_SCHEMA","resume_analyzer").equals("resume_analyzer"))
                throw new IllegalArgumentException("Test database schemas are not allowed in public mode.");
            if(!env.getOrDefault("SUPABASE_DB_SSL_MODE","verify-full").equals("verify-full"))
                throw new IllegalArgumentException("Public hosting requires verified PostgreSQL TLS.");
        }
        return new DeploymentConfig(publicMode,publicMode||Boolean.parseBoolean(env.getOrDefault("CAREER_SECURE_COOKIES","false")),port,hosts);
    }
    private static String validateHost(String host){
        String normalized=host.toLowerCase(Locale.ROOT);
        if(!DNS.matcher(normalized).matches())throw new IllegalArgumentException("Allowed hosts must be exact DNS names with no scheme, path, port or wildcard.");
        return normalized;
    }
    boolean publicMode(){return publicMode;}
    boolean secureCookies(){return secureCookies;}
    int port(){return port;}
    String bindAddress(){return publicMode?"0.0.0.0":"127.0.0.1";}
    boolean allowsHost(String host,int actualPort){
        if(host==null)return false;
        String name=host.toLowerCase(Locale.ROOT);
        if(!publicMode)return name.equals("127.0.0.1:"+actualPort)||name.equals("localhost:"+actualPort);
        return hosts.contains(name)||name.endsWith(":443")&&hosts.contains(name.substring(0,name.length()-4));
    }
    boolean allowsOrigin(String host,String origin,String fetchSite,int actualPort){
        if(!allowsHost(host,actualPort))return false;
        if("cross-site".equalsIgnoreCase(fetchSite)||"same-site".equalsIgnoreCase(fetchSite))return false;
        if(origin==null)return true; // Non-browser clients still need the custom request header.
        String name=host.toLowerCase(Locale.ROOT);
        if(publicMode&&name.endsWith(":443"))name=name.substring(0,name.length()-4);
        String expected=(publicMode?"https://":"http://")+name;
        return expected.equalsIgnoreCase(origin)||(publicMode&&(expected+":443").equalsIgnoreCase(origin));
    }
}
