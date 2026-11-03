package app.miloroute;

import java.net.URI;
import java.util.ArrayList;
import java.util.Arrays;

/** Recovery URLs never extend the ordinary app's origin policy. */
final class OriginMigrationPolicy {
    static final String[] KEYS={"miloroute.road-drafts.v1","miloroute.traveller-profile.v1","miloroute.personal-stops.v1","miloroute.saved-trips.v1"};
    private static final String[] RELEASED={"https://vcr-doug-wiki-rentals.trycloudflare.com","https://holding-phillips-nut-beverage.trycloudflare.com"};
    private static final int[] LIMITS={4500000,8192,96000,4500000};
    static String[] sources(String[] candidates,String target) {
        ArrayList<String> result=new ArrayList<>();
        try {if(NativeURLPolicy.configuredOrigin(target,new URI(target).getHost())==null)return new String[0];}catch(Exception invalid){return new String[0];}
        if(candidates==null||candidates.length>4)return new String[0];
        for(String value:candidates){
            if(value==null||value.equals(target)||!Arrays.asList(RELEASED).contains(value)||result.contains(value))return new String[0];
            result.add(value);
        }
        return result.toArray(new String[0]);
    }
    static String reviewKey(String source,String target){return "reviewed:"+target+":"+source;}
    static boolean mayAcknowledge(int conflicts){return conflicts==0;}
    static String[] pendingSources(String[] sources,String target,java.util.function.Predicate<String> reviewed){
        ArrayList<String> pending=new ArrayList<>();for(String source:sources)if(!reviewed.test(reviewKey(source,target)))pending.add(source);return pending.toArray(new String[0]);
    }
    static int maximum(String key){for(int i=0;i<KEYS.length;i++)if(KEYS[i].equals(key))return LIMITS[i];return -1;}
    static boolean internalDocument(String url,boolean mainFrame){return mainFrame&&"data:text/html;charset=utf-8;base64,".equals(url);}
    static String assetPath(String value,String target) {
        try {
            URI uri=new URI(value),origin=new URI(target);String path=uri.getRawPath(),prefix="/__miloroute_recovery__/";
            if(!NativeURLPolicy.trusts(value,origin)||uri.getRawQuery()!=null||uri.getRawFragment()!=null||!path.startsWith(prefix))return null;
            String relative=path.substring(prefix.length());
            if(!relative.matches("(?:public|shared)/[A-Za-z0-9_./-]+\\.(?:mjs|js)"))return null;
            for(String segment:relative.split("/"))if(segment.equals(".")||segment.equals(".."))return null;
            return "recovery/modules/"+relative;
        }catch(Exception invalid){return null;}
    }
    static final class Transaction {
        private boolean backedUp,cancelled;
        void backedUp(boolean verified){if(!verified)throw new IllegalStateException("Backup verification failed");backedUp=true;}
        void cancel(){cancelled=true;}
        boolean mayImport(boolean foreground){return backedUp&&!cancelled&&foreground;}
    }
}
