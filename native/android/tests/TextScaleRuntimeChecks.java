package app.miloroute;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import android.graphics.Bitmap;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.MotionEvent;
import android.view.WindowInsets;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/** TEST ONLY: owned emulator system-font changes; passive page telemetry and own-app input. */
public final class TextScaleRuntimeChecks extends Instrumentation {
    private volatile MainActivity activity;
    private Bundle arguments;
    private int checks;
    private boolean planned;
    private String expectedValue="TEST ONLY unsaved trip";
    private String expectedRoad="";
    private final JSONArray samples = new JSONArray();
    private final JSONArray screenshots = new JSONArray();
    @Override public void onCreate(Bundle value) { arguments=value; start(); }
    @Override public void callActivityOnResume(Activity value) { super.callActivityOnResume(value); if(value instanceof MainActivity)activity=(MainActivity)value; }
    private void check(boolean condition,String label) { if(!condition)throw new AssertionError(label);checks++;Bundle result=new Bundle();result.putString("check",label);sendStatus(0,result); }
    private void main(Runnable action) { final Throwable[] error={null};runOnMainSync(()->{try{action.run();}catch(Throwable value){error[0]=value;}});if(error[0]!=null)throw new AssertionError("App observation/input failed",error[0]); }
    private WebView web() throws Exception { Field field=MainActivity.class.getDeclaredField("web");field.setAccessible(true);return (WebView)field.get(activity); }
    private JSONObject query(String script) throws Exception {
        CountDownLatch ready=new CountDownLatch(1);final String[] value={null};
        main(()->{try{web().evaluateJavascript("JSON.stringify("+script+")",raw->{value[0]=raw;ready.countDown();});}catch(Exception error){throw new IllegalStateException(error);}});
        if(!ready.await(5,TimeUnit.SECONDS))throw new AssertionError("Passive DOM observation timed out");
        return new JSONObject(String.valueOf(new JSONTokener(value[0]).nextValue()));
    }
    private void ownInput() throws Exception {
        final boolean[] allowed={false};AccessibilityNodeInfo root=null;long until=SystemClock.elapsedRealtime()+5000;
        do{
            main(()->{try{allowed[0]=web().isShown()&&web().hasWindowFocus();}catch(Exception error){throw new IllegalStateException(error);}});
            if(root!=null)root.recycle();root=getUiAutomation().getRootInActiveWindow();
            if(allowed[0]&&root!=null&&"app.miloroute".contentEquals(root.getPackageName()))break;
            SystemClock.sleep(100);
        }while(SystemClock.elapsedRealtime()<until);
        try{check(allowed[0]&&root!=null&&"app.miloroute".contentEquals(root.getPackageName()),"native input targets only own visible foreground app; window="+allowed[0]+", root="+(root==null?"null":root.getPackageName()));}finally{if(root!=null)root.recycle();}
    }
    private void touch(float x,float y) throws Exception {
        ownInput();long down=SystemClock.uptimeMillis();
        for(int i=0;i<=1;i++){
            long now=SystemClock.uptimeMillis();int action=i==0?MotionEvent.ACTION_DOWN:i==1?MotionEvent.ACTION_UP:MotionEvent.ACTION_MOVE;
            MotionEvent event=MotionEvent.obtain(down,now,action,x,y,0);
            try{sendPointerSync(event);}finally{event.recycle();}SystemClock.sleep(60);
        }
        SystemClock.sleep(500);
    }
    private void tapUI(String selector) throws Exception {
        JSONObject p=null,r=null;long until=SystemClock.elapsedRealtime()+8000;
        do{
            p=query("(()=>{const n=document.querySelector("+JSONObject.quote(selector)+"),r=n?.getBoundingClientRect();return {width:innerWidth,height:visualViewport?.height??innerHeight,rect:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null,hit:!!r&&n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}})()");
            r=p.optJSONObject("rect");if(r!=null&&p.optBoolean("hit")&&r.optDouble("top")>=0&&r.optDouble("bottom")<=p.optDouble("height"))break;
            SystemClock.sleep(150);
        }while(SystemClock.elapsedRealtime()<until);
        check(r!=null&&p.optBoolean("hit")&&r.optDouble("top")>=0&&r.optDouble("bottom")<=p.optDouble("height"),"real UI target fully visible: "+selector+" "+p);
        JSONObject n=observe().getJSONObject("native");float scale=(float)(n.getDouble("webWidth")/p.getDouble("width"));
        touch((float)((r.getDouble("left")+r.getDouble("right"))/2*scale),(float)(n.getDouble("webY")+(r.getDouble("top")+r.getDouble("bottom"))/2*scale));
    }
    private void dismissKeyboard() throws Exception {ownInput();sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);SystemClock.sleep(650);}
    private void planTrip() throws Exception {
        tapUI("[data-trip-interface-mode=customize]");
        for(String which:new String[]{"origin","destination"}){
            tapUI("#location-"+which);ownInput();sendStringSync(which.equals("origin")?"Eiffel":"Louvre");SystemClock.sleep(300);dismissKeyboard();
            tapUI("[data-lookup-point="+which+"]");tapUI("#"+which+"-matches .location-match");
        }
        tapUI(".plan-submit");long until=SystemClock.elapsedRealtime()+10000;
        while(!query("({ready:document.body.dataset.routeReady==='true'})").optBoolean("ready")&&SystemClock.elapsedRealtime()<until)SystemClock.sleep(150);
        check(query("({ready:document.body.dataset.routeReady==='true',pins:document.querySelectorAll('[data-marker]').length})").optBoolean("ready"),"normal native address choices and Plan generate selected road");
        SystemClock.sleep(3500);expectedValue=observe().getJSONObject("page").getString("value");
        check(expectedValue.contains("Tour Eiffel"),"selected departure retains exact human address");tapUI("#location-origin");
        expectedRoad=query("({id:document.querySelector('#road-options [data-road-id][aria-pressed=true]')?.dataset.roadId})").getString("id");
    }
    private void plannedRoad(String phase) throws Exception {
        if(!planned)return;
        JSONObject p=query("({ready:document.body.dataset.routeReady==='true',pins:[...document.querySelectorAll('[data-marker]')].map(n=>n.getAttribute('data-marker')),road:document.querySelector('#road-options [data-road-id][aria-pressed=true]')?.dataset.roadId,path:document.querySelector('.route-map__route--selected')?.getAttribute('d'),large:document.documentElement.dataset.largeText,departure:document.querySelector('#location-origin')?.value,destination:document.querySelector('#location-destination')?.value})");
        samples.put(new JSONObject().put("phase",phase+"-road").put("page",p));
        check(p.optBoolean("ready")&&p.getJSONArray("pins").length()==2&&p.optString("departure").equals(expectedValue)&&p.optString("destination").contains("Louvre"),"same selected road and exact address pins survive "+phase);
        check(p.optString("road").equals(expectedRoad)&&!p.optString("path").isEmpty(),"selected route identity and real SVG line survive "+phase);
    }
    private void swipeFlow(boolean down) throws Exception {
        ownInput();JSONObject n=observe().getJSONObject("native");float x=(float)(n.getDouble("webWidth")*.8),start=(float)(n.getDouble("webY")+n.getDouble("webHeight")*(down?.3:.8)),end=(float)(n.getDouble("webY")+n.getDouble("webHeight")*(down?.8:.3));long began=SystemClock.uptimeMillis();
        for(int i=0;i<=12;i++){MotionEvent event=MotionEvent.obtain(began,SystemClock.uptimeMillis(),i==0?MotionEvent.ACTION_DOWN:i==12?MotionEvent.ACTION_UP:MotionEvent.ACTION_MOVE,x,start+(end-start)*i/12,0);try{sendPointerSync(event);}finally{event.recycle();}SystemClock.sleep(25);}SystemClock.sleep(500);
    }
    private void plannedMap() throws Exception {
        dismissKeyboard();check(!observe().getJSONObject("native").optBoolean("imeVisible"),"real Back dismisses keyboard before map inspection");
        for(int i=0;i<6&&query("({scroll:document.querySelector('#workspace').scrollTop})").getDouble("scroll")>2;i++)swipeFlow(true);
        tapUI("[data-map=fit]");
        JSONObject p=query("(()=>{const box=n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom}};return {large:document.documentElement.dataset.largeText,scroll:document.querySelector('#workspace').scrollTop,map:box(document.querySelector('.map-stage')),status:box(document.querySelector('.route-map__status')),credits:box(document.querySelector('.route-map__attribution')),pins:[...document.querySelectorAll('[data-marker]')].map(n=>({...box(n),circle:box(n.querySelector('circle')),glyph:box(n.querySelector('text'))}))}})()");
        samples.put(new JSONObject().put("phase","large-map-native-touch").put("page",p));
        check("true".equals(p.optString("large"))&&p.getDouble("scroll")<=2,"native downward swipe reaches enlarged planner map");
        JSONObject map=p.getJSONObject("map"),status=p.getJSONObject("status"),credits=p.getJSONObject("credits");
        check(status.getDouble("bottom")+196<=credits.getDouble("top"),"native map reserves readable road space between enlarged source text");
        for(int i=0;i<p.getJSONArray("pins").length();i++){JSONObject pin=p.getJSONArray("pins").getJSONObject(i);check(pin.getDouble("left")>=map.getDouble("left")&&pin.getDouble("right")<=map.getDouble("right")&&pin.getDouble("top")>=map.getDouble("top")&&pin.getDouble("bottom")<=map.getDouble("bottom"),"native Fit keeps complete endpoint pin inside map");JSONObject circle=pin.getJSONObject("circle"),glyph=pin.getJSONObject("glyph");check(glyph.getDouble("left")>=circle.getDouble("left")&&glyph.getDouble("right")<=circle.getDouble("right")&&glyph.getDouble("top")>=circle.getDouble("top")&&glyph.getDouble("bottom")<=circle.getDouble("bottom")&&Math.abs((glyph.getDouble("top")+glyph.getDouble("bottom")-circle.getDouble("top")-circle.getDouble("bottom"))/2)<=2,"native pin glyph stays centered within fixed circle");}
        capture("planned-large-map.png");
        // Reopen the unchanged selected address by a genuine touch before background restoration.
        for(int i=0;i<4;i++){JSONObject r=query("({bottom:document.querySelector('#location-origin').getBoundingClientRect().bottom,height:innerHeight})");if(r.getDouble("bottom")<=r.getDouble("height")-100)break;swipeFlow(false);}
        tapUI("#location-origin");visibleInput(observe(),true);plannedRoad("large-map-return");
    }
    private void capture(String name) throws Exception {
        ownInput();Bitmap bitmap=getUiAutomation().takeScreenshot();check(bitmap!=null,"owned emulator screenshot captured");
        try(FileOutputStream stream=new FileOutputStream(new File(getTargetContext().getCacheDir(),name))){check(bitmap.compress(Bitmap.CompressFormat.PNG,100,stream),"owned native screenshot saved");}finally{bitmap.recycle();}
        screenshots.put(name);
    }
    private JSONObject observe() throws Exception {
        CountDownLatch ready=new CountDownLatch(1);final String[] value={null};final JSONObject nativeState=new JSONObject();
        main(()->{try{
            WebView view=web();int[] xy=new int[2];view.getLocationOnScreen(xy);WindowInsets insets=activity.getWindow().getDecorView().getRootWindowInsets();
            nativeState.put("activity",System.identityHashCode(activity)).put("webView",System.identityHashCode(view)).put("fontScale",activity.getResources().getConfiguration().fontScale).put("textZoom",view.getSettings().getTextZoom())
                .put("webY",xy[1]).put("webWidth",view.getWidth()).put("webHeight",view.getHeight()).put("decorBottom",activity.getWindow().getDecorView().getHeight()).put("imeVisible",insets!=null&&insets.isVisible(WindowInsets.Type.ime())).put("imeBottom",insets==null?0:insets.getInsets(WindowInsets.Type.ime()).bottom);
            view.evaluateJavascript("JSON.stringify((()=>{const input=document.querySelector('#location-origin'),button=document.querySelector('#trip-interface button'),tree=button&&document.createTreeWalker(button,NodeFilter.SHOW_TEXT);let text;while(tree&&(text=tree.nextNode()))if(text.textContent.trim())break;const range=document.createRange();if(text)range.selectNodeContents(text);const r=input?.getBoundingClientRect();return {origin:location.origin,instance:performance.timeOrigin,value:input?.value,active:document.activeElement?.id,inputFont:input?parseFloat(getComputedStyle(input).fontSize):0,width:innerWidth,height:innerHeight,viewportHeight:visualViewport?.height,rect:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null,fullHeightVisible:!!r&&[r.top+2,r.top+r.height/2,r.bottom-2].every(y=>input.contains(document.elementFromPoint(r.left+r.width/2,y))),glyph:text?Math.max(...[...range.getClientRects()].map(r=>r.height)):0}})())",raw->{value[0]=raw;ready.countDown();});
        }catch(Exception error){throw new IllegalStateException(error);}});
        if(!ready.await(5,TimeUnit.SECONDS))throw new AssertionError("Bounded page observation timed out");
        return new JSONObject().put("native",nativeState).put("page",new JSONObject(String.valueOf(new JSONTokener(value[0]).nextValue())));
    }
    private JSONObject awaitScale(float scale) throws Exception {
        long until=SystemClock.elapsedRealtime()+15000;JSONObject value=null;
        do { SystemClock.sleep(150);try{value=observe();if(Math.abs(value.getJSONObject("native").getDouble("fontScale")-scale)<.01&&value.getJSONObject("page").optDouble("glyph")>0)return value;}catch(Exception ignored){} }while(SystemClock.elapsedRealtime()<until);
        throw new AssertionError("Actual configuration did not reach requested scale: "+value);
    }
    private void phase(String name) { Bundle result=new Bundle();result.putString("phase",name);sendStatus(0,result); }
    private void typeUnsavedAddress() throws Exception {
        CountDownLatch ready=new CountDownLatch(1);final String[] value={null};
        main(()->{try{web().evaluateJavascript("JSON.stringify((()=>{const r=document.querySelector('#location-origin').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})())",raw->{value[0]=raw;ready.countDown();});}catch(Exception error){throw new IllegalStateException(error);}});
        if(!ready.await(5,TimeUnit.SECONDS))throw new AssertionError("Input geometry timed out");
        JSONObject point=new JSONObject(String.valueOf(new JSONTokener(value[0]).nextValue()));final float[] screen=new float[2];
        main(()->{try{WebView view=web();check(view.isShown()&&view.hasWindowFocus(),"input targets own visible focused app");int[] xy=new int[2];view.getLocationOnScreen(xy);float density=activity.getResources().getDisplayMetrics().density;screen[0]=xy[0]+(float)point.optDouble("x")*density;screen[1]=xy[1]+(float)point.optDouble("y")*density;}catch(Exception error){throw new IllegalStateException(error);}});
        long down=SystemClock.uptimeMillis();MotionEvent press=MotionEvent.obtain(down,down,MotionEvent.ACTION_DOWN,screen[0],screen[1],0),release=MotionEvent.obtain(down,down+60,MotionEvent.ACTION_UP,screen[0],screen[1],0);
        try{sendPointerSync(press);sendPointerSync(release);}finally{press.recycle();release.recycle();}
        SystemClock.sleep(700);check("location-origin".equals(observe().getJSONObject("page").optString("active")),"real tap focuses unsaved address field");sendStringSync("TEST ONLY unsaved trip");SystemClock.sleep(400);
    }
    private void samePage(JSONObject before,JSONObject after) throws Exception {
        JSONObject first=before.getJSONObject("native"),last=after.getJSONObject("native");
        check(first.getInt("activity")==last.getInt("activity"),"font change retains Activity instance");
        check(first.getInt("webView")==last.getInt("webView"),"font change retains WebView instance");
        check(before.getJSONObject("page").getDouble("instance")==after.getJSONObject("page").getDouble("instance"),"font change never reloads page");
        check(expectedValue.equals(after.getJSONObject("page").optString("value")),"exact input survives font change");
    }
    private void visibleInput(JSONObject sample,boolean requireKeyboard) throws Exception {
        JSONObject n=sample.getJSONObject("native"),p=sample.getJSONObject("page"),r=p.getJSONObject("rect");
        double scale=n.getDouble("webWidth")/p.getDouble("width"),top=n.getDouble("webY")+r.getDouble("top")*scale,bottom=n.getDouble("webY")+r.getDouble("bottom")*scale;
        if(requireKeyboard)check(n.getBoolean("imeVisible"),"actual software keyboard remains visible during foreground text change");
        check(r.getDouble("left")>=0&&r.getDouble("right")<=p.getDouble("width")&&r.getDouble("top")>=0&&r.getDouble("bottom")<=p.getDouble("viewportHeight")&&p.getBoolean("fullHeightVisible"),"focused input full rectangle clears visible viewport and DOM overlays");
        check(top>=n.getDouble("webY")-2&&bottom<=n.getDouble("webY")+n.getDouble("webHeight")+2&&bottom<=n.getDouble("decorBottom")-n.getDouble("imeBottom")+2,"focused native input clears actual software keyboard");
    }
    @Override public void onStart() {
        Bundle output=new Bundle();try{
            planned=arguments!=null&&"planned-text-size".equals(arguments.getString("scenario"));
            check(arguments!=null&&(planned||"text-size".equals(arguments.getString("scenario")))&&arguments.getString("emulator_serial","").startsWith("emulator-"),"explicit isolated emulator scenario");
            check(BuildConfig.DEBUG&&"https://127.0.0.1:4446".equals(BuildConfig.APP_ORIGIN)&&"127.0.0.1".equals(BuildConfig.APP_HOST),"exact debug-only local fixture selected");
            activity=(MainActivity)startActivitySync(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            JSONObject before=awaitScale(1);long until=SystemClock.elapsedRealtime()+10000;
            while(!"https://127.0.0.1:4446".equals(before.getJSONObject("page").optString("origin"))&&SystemClock.elapsedRealtime()<until){SystemClock.sleep(150);before=observe();}
            if(planned)planTrip();else typeUnsavedAddress();before=observe();samples.put(new JSONObject().put("phase","baseline").put("sample",before));visibleInput(before,true);plannedRoad("baseline");if(planned)capture("planned-default.png");phase("font-large");
            JSONObject large=awaitScale(2);SystemClock.sleep(800);large=observe();samples.put(new JSONObject().put("phase","large").put("sample",large));
            samePage(before,large);visibleInput(large,true);check(large.getJSONObject("page").getDouble("glyph")>=before.getJSONObject("page").getDouble("glyph")*1.7,"actual native WebView glyph enlarges");
            check("location-origin".equals(large.getJSONObject("page").optString("active")),"foreground font change retains web input focus");
            plannedRoad("large");if(planned)capture("planned-large-focused.png");
            if(planned)plannedMap();
            main(()->activity.moveTaskToBack(true));phase("font-normal-background");long settingDeadline=SystemClock.elapsedRealtime()+10000;
            while(Settings.System.getFloat(getTargetContext().getContentResolver(),Settings.System.FONT_SCALE,-1)!=1f&&SystemClock.elapsedRealtime()<settingDeadline)SystemClock.sleep(100);
            check(Settings.System.getFloat(getTargetContext().getContentResolver(),Settings.System.FONT_SCALE,-1)==1f,"real font setting changes while app is backgrounded");
            // Android may defer the stopped Activity's resource update until it resumes.
            getTargetContext().startActivity(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));JSONObject normal=awaitScale(1);SystemClock.sleep(700);normal=observe();samples.put(new JSONObject().put("phase","normal-return").put("sample",normal));
            samePage(before,normal);visibleInput(normal,false);check(normal.getJSONObject("page").getDouble("glyph")==before.getJSONObject("page").getDouble("glyph"),"return restores baseline glyph size without compounding");
            check(normal.getJSONObject("native").getInt("textZoom")==before.getJSONObject("native").getInt("textZoom"),"return restores baseline native text zoom");
            plannedRoad("normal-return");if(planned)capture("planned-restored.png");
            output.putString("result","PASS");
        }catch(Throwable error){output.putString("result","FAIL");output.putString("failure",error.toString());}
        output.putInt("checks",checks);output.putString("samples",samples.toString());output.putString("screenshots",screenshots.toString());finish(Activity.RESULT_OK,output);
    }
}
