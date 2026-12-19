import java.util.ArrayDeque;

/** Small bounded, in-process rolling-window limiter; timestamps are monotonic. */
final class WindowLimit {
    private final int maximum;
    private final long windowNanos;
    private final ArrayDeque<Long> entries=new ArrayDeque<>();
    WindowLimit(int maximum,long windowSeconds){
        if(maximum<1||windowSeconds<1)throw new IllegalArgumentException("Invalid request limit.");
        this.maximum=maximum;this.windowNanos=java.util.concurrent.TimeUnit.SECONDS.toNanos(windowSeconds);
    }
    synchronized boolean take(){return takeAt(System.nanoTime());}
    synchronized boolean takeAt(long now){
        while(!entries.isEmpty()&&now-entries.peekFirst()>=windowNanos)entries.removeFirst();
        if(entries.size()>=maximum)return false;
        entries.addLast(now);return true;
    }
    static int positiveSetting(String name,int fallback,int maximum){
        String value=System.getenv().getOrDefault(name,String.valueOf(fallback));
        try{int n=Integer.parseInt(value);if(n>=1&&n<=maximum)return n;}catch(NumberFormatException ignored){}
        throw new IllegalArgumentException(name+" must be an integer between 1 and "+maximum+".");
    }
}
