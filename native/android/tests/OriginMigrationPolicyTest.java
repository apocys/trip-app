package app.miloroute;
public final class OriginMigrationPolicyTest {
    private static int checks;
    private static void check(boolean condition) {if(!condition)throw new AssertionError("Recovery policy check "+checks);checks++;}
    public static void main(String[] args) {
        String old="https://vcr-doug-wiki-rentals.trycloudflare.com",target="https://trips.example.test";
        check(OriginMigrationPolicy.sources(new String[]{old},target).length==1);
        for(String value:new String[]{"https://unreleased.example","http://old.example","https://old.example/path","https://user@old.example","https://old.example?x","https://old.example#x",target})check(OriginMigrationPolicy.sources(new String[]{value},target).length==0);
        check(OriginMigrationPolicy.assetPath("https://trips.example.test/__miloroute_recovery__/public/origin-migration.mjs",target).equals("recovery/modules/public/origin-migration.mjs"));
        for(String value:new String[]{"https://evil.test/__miloroute_recovery__/public/a.mjs","https://trips.example.test/__miloroute_recovery__/../secrets","https://trips.example.test/__miloroute_recovery__/public/%2e%2e/a.mjs","https://trips.example.test/__miloroute_recovery__/public/a.mjs?x","file:///secrets"})check(OriginMigrationPolicy.assetPath(value,target)==null);
        OriginMigrationPolicy.Transaction transaction=new OriginMigrationPolicy.Transaction();
        check(!transaction.mayImport(true));try{transaction.backedUp(false);throw new AssertionError();}catch(IllegalStateException expected){}check(!transaction.mayImport(true));transaction.backedUp(true);check(transaction.mayImport(true));check(!transaction.mayImport(false));transaction.cancel();check(!transaction.mayImport(true));
        check(OriginMigrationPolicy.maximum(OriginMigrationPolicy.KEYS[0])==4500000);check(OriginMigrationPolicy.maximum("unowned")==-1);
        check(!OriginMigrationPolicy.reviewKey(old,target).equals(OriginMigrationPolicy.reviewKey("https://holding-phillips-nut-beverage.trycloudflare.com",target)));
        String other="https://holding-phillips-nut-beverage.trycloudflare.com";
        check(OriginMigrationPolicy.pendingSources(new String[]{old,other},target,key->key.equals(OriginMigrationPolicy.reviewKey(old,target)))[0].equals(other));
        check(!OriginMigrationPolicy.mayAcknowledge(1));check(OriginMigrationPolicy.mayAcknowledge(0));
        check(OriginMigrationPolicy.internalDocument("data:text/html;charset=utf-8;base64,",true));
        check(!OriginMigrationPolicy.internalDocument("data:text/html;charset=utf-8;base64,",false));
        for(String value:new String[]{"data:text/html,evil","data:text/html;charset=utf-8;base64,ZXZpbA==","https://evil.test","about:blank",null})check(!OriginMigrationPolicy.internalDocument(value,true));
        System.out.println("OriginMigrationPolicy: "+checks+" checks passed");
    }
}
