package app.miloroute;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.MotionEvent;
import android.view.WindowInsets;
import android.webkit.WebView;
import java.lang.reflect.Field;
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
    private final JSONArray samples = new JSONArray();
    @Override public void onCreate(Bundle value) { arguments=value; start(); }
    @Override public void callActivityOnResume(Activity value) { super.callActivityOnResume(value); if(value instanceof MainActivity)activity=(MainActivity)value; }
    private void check(boolean condition,String label) { if(!condition)throw new AssertionError(label);checks++;Bundle result=new Bundle();result.putString("check",label);sendStatus(0,result); }
    private void main(Runnable action) { final Throwable[] error={null};runOnMainSync(()->{try{action.run();}catch(Throwable value){error[0]=value;}});if(error[0]!=null)throw new AssertionError("App observation/input failed",error[0]); }
    private WebView web() throws Exception { Field field=MainActivity.class.getDeclaredField("web");field.setAccessible(true);return (WebView)field.get(activity); }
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
        check("TEST ONLY unsaved trip".equals(after.getJSONObject("page").optString("value")),"unsaved exact input survives font change");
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
            check(arguments!=null&&"text-size".equals(arguments.getString("scenario"))&&arguments.getString("emulator_serial","").startsWith("emulator-"),"explicit isolated emulator scenario");
            check(BuildConfig.DEBUG&&"https://127.0.0.1:4446".equals(BuildConfig.APP_ORIGIN)&&"127.0.0.1".equals(BuildConfig.APP_HOST),"exact debug-only local fixture selected");
            activity=(MainActivity)startActivitySync(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            JSONObject before=awaitScale(1);long until=SystemClock.elapsedRealtime()+10000;
            while(!"https://127.0.0.1:4446".equals(before.getJSONObject("page").optString("origin"))&&SystemClock.elapsedRealtime()<until){SystemClock.sleep(150);before=observe();}
            typeUnsavedAddress();before=observe();samples.put(new JSONObject().put("phase","baseline").put("sample",before));visibleInput(before,true);phase("font-large");
            JSONObject large=awaitScale(2);SystemClock.sleep(800);large=observe();samples.put(new JSONObject().put("phase","large").put("sample",large));
            samePage(before,large);visibleInput(large,true);check(large.getJSONObject("page").getDouble("glyph")>=before.getJSONObject("page").getDouble("glyph")*1.7,"actual native WebView glyph enlarges");
            check("location-origin".equals(large.getJSONObject("page").optString("active")),"foreground font change retains web input focus");
            main(()->activity.moveTaskToBack(true));phase("font-normal-background");long settingDeadline=SystemClock.elapsedRealtime()+10000;
            while(Settings.System.getFloat(getTargetContext().getContentResolver(),Settings.System.FONT_SCALE,-1)!=1f&&SystemClock.elapsedRealtime()<settingDeadline)SystemClock.sleep(100);
            check(Settings.System.getFloat(getTargetContext().getContentResolver(),Settings.System.FONT_SCALE,-1)==1f,"real font setting changes while app is backgrounded");
            // Android may defer the stopped Activity's resource update until it resumes.
            getTargetContext().startActivity(new Intent(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));JSONObject normal=awaitScale(1);SystemClock.sleep(700);normal=observe();samples.put(new JSONObject().put("phase","normal-return").put("sample",normal));
            samePage(before,normal);visibleInput(normal,false);check(normal.getJSONObject("page").getDouble("glyph")==before.getJSONObject("page").getDouble("glyph"),"return restores baseline glyph size without compounding");
            check(normal.getJSONObject("native").getInt("textZoom")==before.getJSONObject("native").getInt("textZoom"),"return restores baseline native text zoom");
            output.putString("result","PASS");
        }catch(Throwable error){output.putString("result","FAIL");output.putString("failure",error.toString());}
        output.putInt("checks",checks);output.putString("samples",samples.toString());finish(Activity.RESULT_OK,output);
    }
}
