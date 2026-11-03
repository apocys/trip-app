package app.miloroute;

import android.app.Activity;
import android.graphics.Color;
import android.os.Handler;
import android.util.AtomicFile;
import android.util.JsonWriter;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ScrollView;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.io.FileInputStream;
import java.io.FilterOutputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.DigestOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Native-owned, offline-only recovery. No capability bridge or arbitrary origin entry point. */
final class OriginMigration {
    private static final String PREFERENCES="miloroute.origin-recovery";
    private static final int CHUNK=32768,MAX_TOTAL=10000000;
    private final Activity activity;
    private final FrameLayout root;
    private final String target;
    private final String[] sources;
    private final BooleanSupplier foreground;
    private final Runnable openApp;
    private final Handler handler=new Handler();
    private LinearLayout panel;
    private ScrollView scroll;
    private WebView recovery;
    private int generation,total;
    private boolean working,disposed;
    private String activeSource;
    private OriginMigrationPolicy.Transaction transaction;
    private final boolean french;

    OriginMigration(Activity activity,FrameLayout root,String target,String[] configured,BooleanSupplier foreground,Runnable openApp) {
        this.activity=activity;this.root=root;this.target=target;this.sources=OriginMigrationPolicy.sources(configured,target);
        this.foreground=foreground;this.openApp=openApp;
        french="fr".equals(activity.getResources().getConfiguration().getLocales().get(0).getLanguage());
    }
    boolean showIfNeeded() {
        if(pendingSources().length==0)return false;
        prompt(null);return true;
    }
    private String[] pendingSources(){return OriginMigrationPolicy.pendingSources(sources,target,key->activity.getSharedPreferences(PREFERENCES,0).getBoolean(key,false));}
    private String text(String en,String fr){return french?fr:en;}
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    private void screen(String title,String message) {
        if(scroll!=null)root.removeView(scroll);
        panel=new LinearLayout(activity);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(24),dp(28),dp(24),dp(24));
        panel.setBackgroundColor(Color.rgb(250,251,246));scroll=new ScrollView(activity);scroll.setFillViewport(true);scroll.addView(panel);root.addView(scroll,new FrameLayout.LayoutParams(-1,-1));
        TextView heading=new TextView(activity);heading.setText(title);heading.setTextSize(24);heading.setTextColor(Color.rgb(37,72,60));if(android.os.Build.VERSION.SDK_INT>=28)heading.setAccessibilityHeading(true);panel.addView(heading);
        TextView body=new TextView(activity);body.setText(message);body.setTextSize(17);body.setTextColor(Color.rgb(37,72,60));body.setPadding(0,dp(20),0,dp(20));panel.addView(body);
    }
    private void button(String label,Runnable action) {
        Button button=new Button(activity);button.setText(label);button.setMinHeight(dp(48));
        panel.addView(button,new LinearLayout.LayoutParams(-1,-2));button.setOnClickListener(view->{if(!disposed&&foreground.getAsBoolean())action.run();});
    }
    private void prompt(String notice) {
        working=false;
        screen(text("Keep your saved trips","Conserver vos trajets"),
                (notice==null?"":notice+"\n\n")+text("The app address is changing. Recover saved roads, your profile and favourite stops from a previous version. Recovery stays on this device and never replaces existing data. Original data is kept. Skip opens the app for this session; restart to recover later.",
                "L’adresse de l’application change. Récupérez les trajets enregistrés, votre profil et vos lieux favoris d’une version précédente. La récupération reste sur cet appareil et ne remplace jamais les données existantes. Les originaux sont conservés. Ignorer ouvre l’application pour cette session ; redémarrez-la pour récupérer plus tard."));
        String[] pending=pendingSources();
        for(int index=0;index<pending.length;index++){
            final String source=pending[index];
            button(text("Recover previous version","Récupérer la version précédente")+(pending.length>1?" "+(index+1):""),()->start(source));
        }
        button(text("Skip for now","Ignorer pour le moment"),this::continueWithoutMarker);
    }
    private void start(String source) {
        cancelWork();working=true;activeSource=source;total=0;transaction=new OriginMigrationPolicy.Transaction();final int operation=generation;
        screen(text("Recovering locally…","Récupération locale…"),text("Your original data will not be deleted. No provider or booking request is made.","Vos données d’origine ne seront pas supprimées. Aucun appel à un fournisseur ou à une réservation n’est effectué."));
        button(text("Cancel recovery","Annuler la récupération"),()->{cancelWork();prompt(text("Recovery stopped. Your original data is kept.","Récupération arrêtée. Les originaux sont conservés."));});
        load(source,false,operation,()->snapshot(operation,source,sourceBag->load(target,false,operation,()->snapshot(operation,target,targetBag->backup(operation,source,sourceBag,targetBag)))));
    }
    private void load(String origin,boolean schema,int operation,Runnable ready) {
        destroyWebView();recovery=new WebView(activity);
        recovery.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        root.addView(recovery,0,new FrameLayout.LayoutParams(1,1));
        WebSettings settings=recovery.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setBlockNetworkLoads(true);settings.setBlockNetworkImage(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setSupportMultipleWindows(false);
        recovery.setWebViewClient(new WebViewClient(){
            private boolean delivered;
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                // WebView uses this exact internal empty data request to commit loadDataWithBaseURL.
                // Let its native document loader proceed; no HTTP request or arbitrary data URL is allowed.
                if(OriginMigrationPolicy.internalDocument(request.getUrl().toString(),request.isForMainFrame()))return null;
                String path=schema?OriginMigrationPolicy.assetPath(request.getUrl().toString(),target):null;
                if(path!=null)try{return new WebResourceResponse("text/javascript","UTF-8",activity.getAssets().open(path));}catch(Exception ignored){}
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",java.util.Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view,String url){
                if(delivered||!active(operation))return;delivered=true;
                js(operation,"({origin:window.origin,capability:typeof window.MilorouteNative})",value->{
                    if(!origin.equals(value.optString("origin"))||!"undefined".equals(value.optString("capability"))){fail(operation);return;}
                    if(schema)awaitSchema(operation,android.os.SystemClock.elapsedRealtime()+8000,ready);else ready.run();
                });
            }
        });
        try {
            String html;
            if(schema)try(InputStream input=activity.getAssets().open("recovery/index.html")){html=new String(readAll(input),StandardCharsets.UTF_8);}
            else html="<!doctype html><meta charset=utf-8><meta http-equiv=Content-Security-Policy content=\"default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'\"><title>Local recovery</title>";
            recovery.loadDataWithBaseURL(origin+"/",html,"text/html","UTF-8",origin+"/");
        }catch(Exception error){fail(operation);}
    }
    private static byte[] readAll(InputStream input)throws Exception {
        java.io.ByteArrayOutputStream output=new java.io.ByteArrayOutputStream();byte[] buffer=new byte[8192];int count;
        while((count=input.read(buffer))!=-1){if(output.size()+count>65536)throw new IllegalStateException("Recovery asset too large");output.write(buffer,0,count);}return output.toByteArray();
    }
    private boolean active(int operation){return !disposed&&working&&generation==operation&&foreground.getAsBoolean()&&!activity.isFinishing();}
    private interface JsonResult {void accept(JSONObject result)throws Exception;}
    private void js(int operation,String expression,JsonResult result) {
        if(!active(operation)||recovery==null)return;
        recovery.evaluateJavascript("JSON.stringify((()=>{try{return "+expression+"}catch{return {error:true}}})())",raw->{
            if(!active(operation))return;
            try{Object decoded=new JSONTokener(raw).nextValue();if(!(decoded instanceof String))throw new IllegalStateException();JSONObject value=new JSONObject((String)decoded);if(value.optBoolean("error"))throw new IllegalStateException();result.accept(value);}catch(Exception error){fail(operation);}
        });
    }
    private void awaitSchema(int operation,long deadline,Runnable ready) {
        js(operation,"({ready:typeof window.__milorouteRecovery?.prepare==='function'})",value->{
            if(value.optBoolean("ready"))ready.run();else if(android.os.SystemClock.elapsedRealtime()<deadline)handler.postDelayed(()->awaitSchema(operation,deadline,ready),50);else fail(operation);
        });
    }
    private void snapshot(int operation,String origin,JsonResult complete) {
        JSONArray keys=new JSONArray(java.util.Arrays.asList(OriginMigrationPolicy.KEYS));
        js(operation,"(()=>{const keys="+keys+",values={};for(const key of keys)values[key]=localStorage.getItem(key);window.__milorouteRecoveryValues=values;return {origin:window.origin,lengths:Object.fromEntries(keys.map(key=>[key,values[key]===null?-1:values[key].length]))}})()",metadata->{
            if(!origin.equals(metadata.getString("origin")))throw new IllegalStateException();JSONObject lengths=metadata.getJSONObject("lengths"),values=new JSONObject();
            for(String key:OriginMigrationPolicy.KEYS){int length=lengths.getInt(key);if(length< -1||length>OriginMigrationPolicy.maximum(key))throw new IllegalStateException();if(length>0)total+=length;}
            if(total>MAX_TOTAL)throw new IllegalStateException();readKey(operation,lengths,values,0,complete);
        });
    }
    private void readKey(int operation,JSONObject lengths,JSONObject values,int index,JsonResult complete)throws Exception {
        if(index==OriginMigrationPolicy.KEYS.length){complete.accept(values);return;}
        String key=OriginMigrationPolicy.KEYS[index];int length=lengths.getInt(key);
        if(length<0){values.put(key,JSONObject.NULL);readKey(operation,lengths,values,index+1,complete);return;}
        readChunk(operation,key,length,0,new StringBuilder(Math.min(length,65536)),raw->{values.put(key,raw.getString("value"));readKey(operation,lengths,values,index+1,complete);});
    }
    private void readChunk(int operation,String key,int length,int offset,StringBuilder buffer,JsonResult complete) {
        if(offset>=length){try{complete.accept(new JSONObject().put("value",buffer.toString()));}catch(Exception error){fail(operation);}return;}
        int end=Math.min(length,offset+CHUNK);
        js(operation,"({part:window.__milorouteRecoveryValues["+JSONObject.quote(key)+"].slice("+offset+","+end+")})",value->{
            String part=value.getString("part");if(part.length()!=end-offset)throw new IllegalStateException();buffer.append(part);readChunk(operation,key,length,end,buffer,complete);
        });
    }
    private void backup(int operation,String source,JSONObject sourceBag,JSONObject targetBag) {
        destroyWebView();
        new Thread(()->{
            AtomicFile atomic=null;FileOutputStream stream=null;
            try {
                File directory=new File(activity.getFilesDir(),"origin-recovery");if(!directory.isDirectory()&&!directory.mkdirs())throw new IllegalStateException();
                File[] previous=directory.listFiles();long bytes=0;if(previous==null||previous.length>=16)throw new IllegalStateException();for(File file:previous)bytes+=file.length();if(bytes>64000000)throw new IllegalStateException();
                atomic=new AtomicFile(new File(directory,"recovery-"+UUID.randomUUID()+".json"));stream=atomic.startWrite();
                final long available=64000000-bytes;
                OutputStream bounded=new FilterOutputStream(stream){private long written;@Override public void write(int value)throws java.io.IOException{if(++written>available)throw new java.io.IOException("Backup limit");out.write(value);}@Override public void write(byte[] value,int offset,int length)throws java.io.IOException{if((written+=length)>available)throw new java.io.IOException("Backup limit");out.write(value,offset,length);}};
                MessageDigest writtenDigest=MessageDigest.getInstance("SHA-256");
                JsonWriter writer=new JsonWriter(new OutputStreamWriter(new DigestOutputStream(bounded,writtenDigest),StandardCharsets.UTF_8));writer.beginObject();writer.name("version").value(1);writer.name("sourceOrigin").value(source);writer.name("targetOrigin").value(target);
                writeBag(writer,"source",sourceBag);writeBag(writer,"destinationBeforeImport",targetBag);writer.endObject();writer.flush();stream.getFD().sync();byte[] expectedDigest=writtenDigest.digest();atomic.finishWrite(stream);stream=null;
                MessageDigest readDigest=MessageDigest.getInstance("SHA-256");try(InputStream input=new FileInputStream(atomic.getBaseFile())){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1)readDigest.update(buffer,0,count);}
                if(!MessageDigest.isEqual(expectedDigest,readDigest.digest()))throw new IllegalStateException("Backup readback differs");
                handler.post(()->{if(!active(operation))return;transaction.backedUp(true);load(target,true,operation,()->{
                    js(operation,"(()=>{window.__milorouteRecoveryInput={source:{},destination:{}};return {ready:true}})()",initialized->
                        sendBag(operation,"source",sourceBag,0,()->sendBag(operation,"destination",targetBag,0,()->
                            js(operation,"(()=>{window.__milorouteRecoveryPlan=window.__milorouteRecovery.prepare(window.__milorouteRecoveryInput.source,window.__milorouteRecoveryInput.destination);return {valid:window.__milorouteRecoveryPlan.valid}})()",prepared->{
                                if(!prepared.optBoolean("valid")){fail(operation);return;}
                                if(!transaction.mayImport(active(operation)))throw new IllegalStateException();
                                js(operation,"window.__milorouteRecovery.apply(window.__milorouteRecoveryPlan)",result->finishRecovery(operation,result));
                            }))));
                });});
            }catch(Exception error){if(atomic!=null&&stream!=null)atomic.failWrite(stream);handler.post(()->fail(operation));}
        },"Miloroute-local-recovery-backup").start();
    }
    private void sendBag(int operation,String name,JSONObject bag,int index,Runnable complete) {
        if(index==OriginMigrationPolicy.KEYS.length){complete.run();return;}
        String key=OriginMigrationPolicy.KEYS[index],access="window.__milorouteRecoveryInput."+name+"["+JSONObject.quote(key)+"]";
        js(operation,"(()=>{"+access+"="+(bag.isNull(key)?"null":"\"\"")+";return {ready:true}})()",initialized->{
            if(bag.isNull(key))sendBag(operation,name,bag,index+1,complete);
            else sendChunk(operation,access,bag.getString(key),0,()->sendBag(operation,name,bag,index+1,complete));
        });
    }
    private void sendChunk(int operation,String access,String raw,int offset,Runnable complete) {
        if(offset>=raw.length()){complete.run();return;}
        int end=Math.min(raw.length(),offset+CHUNK);
        js(operation,"(()=>{"+access+"+="+JSONObject.quote(raw.substring(offset,end))+";return {ready:true}})()",result->sendChunk(operation,access,raw,end,complete));
    }
    private static void writeBag(JsonWriter writer,String name,JSONObject bag)throws Exception {
        writer.name(name).beginObject();for(String key:OriginMigrationPolicy.KEYS){writer.name(key);if(bag.isNull(key))writer.nullValue();else writer.value(bag.getString(key));}writer.endObject();
    }
    private void finishRecovery(int operation,JSONObject result)throws Exception {
        if(!active(operation))return;destroyWebView();working=false;
        int imported=result.getInt("imported"),present=result.getInt("alreadyPresent"),conflicts=result.getInt("conflicts"),retained=result.getInt("retained");
        screen(text("Recovery reviewed","Récupération vérifiée"),text("Recovered categories: ","Catégories récupérées : ")+(imported+present)+". "+
                text("Existing-data conflicts kept unchanged: ","Conflits conservés sans remplacement : ")+conflicts+".\n\n"+
                text("Roads are historical and must be checked again. Original data and a private recovery backup remain on this device.","Les trajets sont historiques et doivent être vérifiés à nouveau. Les originaux et une sauvegarde privée restent sur cet appareil.")+
                (conflicts>0?"\n\n"+text("Conflicting data was not replaced. This recovery source will be offered again after restarting the app.","Les données en conflit n’ont pas été remplacées. Cette récupération sera proposée à nouveau après le redémarrage de l’application."):"")+(retained>0?"\n\n"+text("Previous sample-trip history is kept in the private backup but was NOT imported. Not all saved history was migrated.","L’ancien historique des trajets de démonstration est conservé dans la sauvegarde privée mais n’a PAS été importé. Tout l’historique enregistré n’a pas été transféré."):""));
        button(text("Continue","Continuer"),()->{
            // This is an acknowledgement, not a claim that every old category was imported.
            if(!OriginMigrationPolicy.mayAcknowledge(conflicts)||activity.getSharedPreferences(PREFERENCES,0).edit().putBoolean(OriginMigrationPolicy.reviewKey(activeSource,target),true).commit())continueWithoutMarker();
            else prompt(text("Could not save recovery acknowledgement. Original data is kept.","Impossible d’enregistrer votre choix. Les originaux sont conservés."));
        });
        button(text("Recover another previous version","Récupérer une autre version précédente"),()->prompt(null));
    }
    private void fail(int operation) {
        if(!active(operation))return;cancelWork();prompt(text("Recovery could not finish. Nothing at the old address was deleted. Any completed private backup is kept; existing destination data was not replaced. Retry or skip for now.","La récupération n’a pas pu aboutir. Aucune donnée de l’ancienne adresse n’a été supprimée. Toute sauvegarde privée terminée est conservée ; les données existantes n’ont pas été remplacées. Réessayez ou ignorez pour le moment."));
    }
    void onPause(){if(working){cancelWork();prompt(text("Recovery paused. Original data and completed backups are kept.","Récupération suspendue. Les originaux et les sauvegardes terminées sont conservés."));}}
    private void continueWithoutMarker(){cancelWork();if(scroll!=null){root.removeView(scroll);scroll=null;panel=null;}disposed=true;openApp.run();}
    private void destroyWebView(){if(recovery!=null){root.removeView(recovery);recovery.stopLoading();recovery.destroy();recovery=null;}}
    private void cancelWork(){generation++;working=false;if(transaction!=null)transaction.cancel();handler.removeCallbacksAndMessages(null);destroyWebView();}
    void dispose(){cancelWork();disposed=true;}
}
