package app.miloroute;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Handler;
import android.os.Looper;
import android.view.PixelCopy;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.io.File;
import java.io.FileOutputStream;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/** TEST ONLY: real app-scoped touchscreen, key and orientation input; read-only DOM telemetry. */
public final class KeyboardRuntimeChecks extends Instrumentation {
    private volatile MainActivity activity;
    private Bundle arguments;
    private int checks;
    private final JSONArray samples = new JSONArray();
    private final JSONArray screenshots = new JSONArray();
    @Override public void onCreate(Bundle value) { arguments = value == null ? new Bundle() : value; start(); }
    @Override public void callActivityOnResume(Activity value) { super.callActivityOnResume(value); if (value instanceof MainActivity) activity = (MainActivity)value; }
    private void check(boolean valid, String label) { if (!valid) throw new AssertionError(label); checks++; Bundle value = new Bundle(); value.putString("check", label); sendStatus(0, value); }
    private void main(Runnable action) { final Throwable[] error = {null}; runOnMainSync(() -> { try { action.run(); } catch(Throwable value) { error[0] = value; } }); if(error[0] != null) throw new AssertionError("Main-thread observation/input failed", error[0]); }
    private Object field(String name) throws Exception { Field field = MainActivity.class.getDeclaredField(name); field.setAccessible(true); return field.get(activity); }
    private JSONObject page(String selector) throws Exception {
        CountDownLatch ready = new CountDownLatch(1); final String[] result = {null};
        String script = "JSON.stringify((()=>{const e=document.querySelector("+JSONObject.quote(selector)+"),r=e?.getBoundingClientRect(),v=visualViewport,h=document.querySelector('.site-header')?.getBoundingClientRect();return {origin:location.origin,instance:performance.timeOrigin,view:document.body.dataset.view,width:innerWidth,height:innerHeight,viewportHeight:v?.height,viewportOffset:v?.offsetTop,scale:v?.scale,active:document.activeElement?.id,inputmode:e?.getAttribute('inputmode'),value:e?.value??null,font:e?parseFloat(getComputedStyle(e).fontSize):0,rect:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null,header:h?{top:h.top,bottom:h.bottom}:null,hitTarget:!!r&&e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),fullHeightVisible:!!r&&[r.top+2,r.top+r.height/2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.left+r.width/2,y))),values:{origin:document.querySelector('#location-origin')?.value,budget:document.querySelector('#trip-budget')?.value}}})())";
        main(() -> { try { ((WebView)field("web")).evaluateJavascript(script, value -> {result[0]=value;ready.countDown();}); } catch(Exception error){throw new IllegalStateException(error);} });
        if(!ready.await(5,TimeUnit.SECONDS)) throw new AssertionError("Read-only DOM observation timeout");
        return new JSONObject(String.valueOf(new JSONTokener(result[0]).nextValue()));
    }
    private JSONObject nativeState() {
        final JSONObject[] result={null}; main(() -> {try {
            WebView web=(WebView)field("web"); View root=activity.getWindow().getDecorView(); WindowInsets insets=root.getRootWindowInsets(); int[] xy=new int[2];web.getLocationOnScreen(xy);
            result[0]=new JSONObject().put("foreground",field("foreground")).put("ready",field("pageReady")).put("shown",web.isShown()).put("focused",web.hasWindowFocus()).put("overlay",field("status")!=null).put("imeVisible",insets!=null&&insets.isVisible(WindowInsets.Type.ime())).put("imeBottom",insets==null?0:insets.getInsets(WindowInsets.Type.ime()).bottom).put("decorBottom",root.getHeight()).put("webX",xy[0]).put("webY",xy[1]).put("webWidth",web.getWidth()).put("webHeight",web.getHeight()).put("orientation",activity.getResources().getConfiguration().orientation);
        }catch(Exception error){throw new IllegalStateException(error);} }); return result[0];
    }
    private void visibleApp() {
        JSONObject state=null; Throwable observationFailure=null; long until=SystemClock.elapsedRealtime()+15000;
        while(SystemClock.elapsedRealtime()<until){try{state=nativeState();if(state.optBoolean("foreground")&&state.optBoolean("ready")&&state.optBoolean("focused")&&state.optBoolean("shown")&&!state.optBoolean("overlay"))break;}catch(Throwable ignored){observationFailure=ignored;}SystemClock.sleep(100);}
        check(state!=null&&state.optBoolean("foreground")&&state.optBoolean("ready")&&state.optBoolean("focused")&&state.optBoolean("shown")&&!state.optBoolean("overlay"),"own foreground app visibly ready without native overlay"+(state==null?"; observation="+observationFailure:"; foreground="+state.optBoolean("foreground")+",ready="+state.optBoolean("ready")+",shown="+state.optBoolean("shown")+",focused="+state.optBoolean("focused")+",overlay="+state.optBoolean("overlay")));
    }
    private void inputGuard(float x,float y) {
        JSONObject current=nativeState();check(current.optBoolean("foreground")&&current.optBoolean("ready")&&current.optBoolean("shown")&&current.optBoolean("focused")&&!current.optBoolean("overlay"),"input remains restricted to the visible foreground test app"); AccessibilityNodeInfo root=null; long deadline=SystemClock.elapsedRealtime()+5000;
        do { if(root!=null)root.recycle(); root=getUiAutomation().getRootInActiveWindow(); if(root!=null&&"app.miloroute".contentEquals(root.getPackageName()))break; SystemClock.sleep(100); } while(SystemClock.elapsedRealtime()<deadline);
        check(root!=null&&"app.miloroute".contentEquals(root.getPackageName()),"touch allowed only within own active app window ("+(root==null?"no accessible root":root.getPackageName())+")"); if(root!=null)root.recycle();
        for(AccessibilityWindowInfo window:getUiAutomation().getWindows()){
            if(window.getType()!=AccessibilityWindowInfo.TYPE_APPLICATION)continue;
            AccessibilityNodeInfo other=window.getRoot();if(other==null)continue;
            try{if(!"app.miloroute".contentEquals(other.getPackageName())){Rect bounds=new Rect();window.getBoundsInScreen(bounds);check(!bounds.contains(Math.round(x),Math.round(y)),"touch target does not intersect another app overlay");}}finally{other.recycle();}
        }
    }
    private void touch(float x,float y) {
        visibleApp();inputGuard(x,y);
        long now=SystemClock.uptimeMillis(); MotionEvent down=MotionEvent.obtain(now,now,MotionEvent.ACTION_DOWN,x,y,0);down.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try{check(getUiAutomation().injectInputEvent(down,true),"own app touch down delivered");}finally{down.recycle();}SystemClock.sleep(60);
        MotionEvent up=MotionEvent.obtain(now,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,x,y,0);up.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try{check(getUiAutomation().injectInputEvent(up,true),"own app touch up delivered");}finally{up.recycle();}
    }
    private void tap(String selector) throws Exception {
        JSONObject p=page(selector),r=p.optJSONObject("rect"),n=nativeState();samples.put(new JSONObject().put("phase","before-touch "+selector).put("page",p).put("native",n));
        check(p.optBoolean("hitTarget"),"target "+selector+" receives native touch without an overlapping DOM control");
        check(r!=null&&r.optDouble("width")>0&&r.optDouble("height")>0&&r.optDouble("top")>=0&&r.optDouble("bottom")<=p.optDouble("viewportHeight",p.optDouble("height")),"target "+selector+" visible for actual touch");
        float scale=(float)(n.getDouble("webWidth")/p.getDouble("width"));
        touch((float)(n.getDouble("webX")+(r.getDouble("left")+r.getDouble("right"))/2*scale),(float)(n.getDouble("webY")+(r.getDouble("top")+r.getDouble("bottom"))/2*scale));SystemClock.sleep(700);
    }
    private void swipeUp() throws Exception {
        visibleApp(); JSONObject n=nativeState();float x=(float)(n.getDouble("webX")+n.getDouble("webWidth")*.5),start=(float)(n.getDouble("webY")+n.getDouble("webHeight")*.8),end=(float)(n.getDouble("webY")+n.getDouble("webHeight")*.2);long now=SystemClock.uptimeMillis();
        for(int i=0;i<=12;i++)inputGuard(x,start+(end-start)*i/12);
        for(int i=0;i<=12;i++){inputGuard(x,start+(end-start)*i/12);MotionEvent event=MotionEvent.obtain(now,SystemClock.uptimeMillis(),i==0?MotionEvent.ACTION_DOWN:i==12?MotionEvent.ACTION_UP:MotionEvent.ACTION_MOVE,x,start+(end-start)*i/12,0);event.setSource(InputDevice.SOURCE_TOUCHSCREEN);try{check(getUiAutomation().injectInputEvent(event,true),"own app scrolling touch delivered");}finally{event.recycle();}SystemClock.sleep(25);}SystemClock.sleep(350);
    }
    private JSONObject observe(String phase,String selector,boolean ime) throws Exception {
        JSONObject n=null;long until=SystemClock.elapsedRealtime()+5000;do{n=nativeState();if(n.optBoolean("imeVisible")==ime)break;SystemClock.sleep(100);}while(SystemClock.elapsedRealtime()<until);
        JSONObject p=page(selector);samples.put(new JSONObject().put("phase",phase).put("page",p).put("native",n));
        check(n.optBoolean("imeVisible")==ime,"native WindowInsets IME visibility matches "+phase);
        if(ime){JSONObject r=p.getJSONObject("rect");double scale=n.getDouble("webWidth")/p.getDouble("width"),top=n.getDouble("webY")+r.getDouble("top")*scale,bottom=n.getDouble("webY")+r.getDouble("bottom")*scale;
            check(selector.substring(1).equals(p.optString("active")),"real touch focused "+selector);check(p.optBoolean("fullHeightVisible"),"focused field full height remains visible without overlapping DOM controls");
            check(p.getDouble("font")>=16&&r.getDouble("height")>=44,"focused field font and touch target meet mobile bounds");
            check(top>=n.getDouble("webY")-2&&bottom<=n.getDouble("webY")+n.getDouble("webHeight")+2&&bottom<=n.getDouble("decorBottom")-n.getDouble("imeBottom")+2,"focused native field rectangle clears actual software IME");}
        return p;
    }
    private void capture(String name) throws Exception {
        visibleApp(); AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
        check(root!=null&&"app.miloroute".contentEquals(root.getPackageName()),"screenshot captures only own foreground app window surface; IME is observed separately");if(root!=null)root.recycle();
        final Bitmap[] copied={null};final int[] status={-1};CountDownLatch complete=new CountDownLatch(1);
        main(()->{try{WebView web=(WebView)field("web");int[] xy=new int[2];web.getLocationInWindow(xy);copied[0]=Bitmap.createBitmap(web.getWidth(),web.getHeight(),Bitmap.Config.ARGB_8888);PixelCopy.request(activity.getWindow(),new Rect(xy[0],xy[1],xy[0]+web.getWidth(),xy[1]+web.getHeight()),copied[0],value->{status[0]=value;complete.countDown();},new Handler(Looper.getMainLooper()));}catch(Exception error){throw new IllegalStateException(error);}});
        check(complete.await(5,TimeUnit.SECONDS)&&status[0]==PixelCopy.SUCCESS,"native own-app Window surface captured without other apps or IME");
        Bitmap image=copied[0];File file=new File(getTargetContext().getCacheDir(),name);
        try(FileOutputStream stream=new FileOutputStream(file)){check(image.compress(Bitmap.CompressFormat.PNG,100,stream),"native test screenshot written");}finally{image.recycle();}
        screenshots.put(name);
    }
    private void rotate(int requested,int expected) {
        main(()->activity.setRequestedOrientation(requested)); long until=SystemClock.elapsedRealtime()+12000;
        do{SystemClock.sleep(150);try{if(nativeState().optInt("orientation")==expected)break;}catch(Throwable ignored){}}while(SystemClock.elapsedRealtime()<until);
        visibleApp();check(nativeState().optInt("orientation")==expected,"own Activity reached requested native orientation");SystemClock.sleep(900);
    }
    private void keyGuard() {JSONObject n=nativeState();inputGuard((float)(n.optDouble("webX")+n.optDouble("webWidth")/2),(float)(n.optDouble("webY")+n.optDouble("webHeight")*.95));check(n.optBoolean("imeVisible"),"key input targets own focused app with real visible IME");}
    private void type(String raw) {keyGuard();sendStringSync(raw);}
    private void dismiss() throws Exception {keyGuard();sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);SystemClock.sleep(900);observe("keyboard-dismissed","#location-origin",false);}
    @Override public void onStart() {
        Bundle output=new Bundle();try{
            check("keyboard-rotation".equals(arguments.getString("scenario"))&&!arguments.getString("physical_serial", "").isEmpty()&&!arguments.getString("physical_serial", "").startsWith("emulator-"),"explicit bounded physical keyboard scenario selected");
            check(BuildConfig.DEBUG&&(getTargetContext().getApplicationInfo().flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0&&"https://127.0.0.1:4444".equals(BuildConfig.APP_ORIGIN)&&"127.0.0.1".equals(BuildConfig.APP_HOST),"exact debug-only app loopback fixture selected");
            check("SM-F946B".equals(Build.MODEL)&&!"ranchu".equals(Build.HARDWARE)&&Build.VERSION.SDK_INT>=30,"declared physical Fold supports native IME observation");
            check(getTargetContext().getSystemService(PowerManager.class).isInteractive()&&!getTargetContext().getSystemService(KeyguardManager.class).isKeyguardLocked(),"phone already awake and unlocked");
            AccessibilityServiceInfo service=getUiAutomation().getServiceInfo();service.flags|=AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;getUiAutomation().setServiceInfo(service);
            Intent intent=new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);activity=(MainActivity)startActivitySync(intent);visibleApp();rotate(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT,Configuration.ORIENTATION_PORTRAIT);
            check("https://127.0.0.1:4444".equals(page("#location-origin").getString("origin")),"unchanged production page at exact fixture origin");
            tap("#location-origin");observe("portrait-address-keyboard","#location-origin",true);type("TEST ONLY Paris raw");SystemClock.sleep(500);JSONObject initial=observe("portrait-address-raw","#location-origin",true);check("TEST ONLY Paris raw".equals(initial.getString("value")),"native key events preserve exact raw address");capture("keyboard-portrait-address.png");
            rotate(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE,Configuration.ORIENTATION_LANDSCAPE);JSONObject landscape=page("#location-origin");samples.put(new JSONObject().put("phase","landscape-after-rotation").put("page",landscape).put("native",nativeState()));
            check(initial.getDouble("instance")==landscape.getDouble("instance")&&"TEST ONLY Paris raw".equals(landscape.optString("value")),"rotation retains the same live page and raw address");
            if(!nativeState().optBoolean("imeVisible"))tap("#location-origin");capture("keyboard-landscape-address.png");observe("landscape-address-keyboard","#location-origin",true);
            rotate(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT,Configuration.ORIENTATION_PORTRAIT);check(initial.getDouble("instance")==page("#location-origin").getDouble("instance"),"portrait return retains live page");
            if(!nativeState().optBoolean("imeVisible"))tap("#location-origin");observe("portrait-address-return","#location-origin",true);dismiss();
            tap("#trip-preferences > summary");for(int i=0;i<8;i++){JSONObject p=page("#trip-budget"),r=p.getJSONObject("rect");if(r.getDouble("top")>=0&&r.getDouble("bottom")<=p.getDouble("viewportHeight")-90&&p.optBoolean("hitTarget"))break;swipeUp();}
            tap("#trip-budget");observe("portrait-decimal-keyboard","#trip-budget",true);type("125.50");SystemClock.sleep(350);JSONObject budget=observe("portrait-decimal-raw","#trip-budget",true);check("decimal".equals(budget.optString("inputmode")),"production field requests decimal software keyboard");check("125.50".equals(budget.optString("value")),"native decimal key events retain raw decimal formatting");
            rotate(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE,Configuration.ORIENTATION_LANDSCAPE);check(initial.getDouble("instance")==page("#trip-budget").getDouble("instance")&&"125.50".equals(page("#trip-budget").optString("value")),"landscape retains same page and raw decimal");if(!nativeState().optBoolean("imeVisible"))tap("#trip-budget");capture("keyboard-landscape-decimal.png");observe("landscape-decimal-keyboard","#trip-budget",true);
            rotate(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT,Configuration.ORIENTATION_PORTRAIT);if(!nativeState().optBoolean("imeVisible"))tap("#trip-budget");observe("portrait-decimal-return","#trip-budget",true);dismiss();
            JSONObject finalPage=page("#location-origin");check("TEST ONLY Paris raw".equals(finalPage.getJSONObject("values").getString("origin"))&&"125.50".equals(finalPage.getJSONObject("values").getString("budget")),"final raw address and decimal remain unchanged");
            JSONObject header=finalPage.getJSONObject("header");check(header.getDouble("top")>=-2&&header.getDouble("bottom")<=finalPage.getDouble("viewportHeight")&&finalPage.getDouble("scale")==1,"keyboard dismissal restores visible header without viewport zoom");
            output.putString("result","PASS");
        }catch(Throwable error){output.putString("result","FAIL");output.putString("failure",error.toString());}
        finally{output.putInt("checks",checks);output.putString("samples",samples.toString());output.putString("screenshots",screenshots.toString());if(activity!=null)try{main(()->{activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);activity.finish();});}catch(Throwable cleanup){output.putString("result","FAIL");output.putString("cleanupFailure",cleanup.toString());}finish(Activity.RESULT_OK,output);}
    }
}
