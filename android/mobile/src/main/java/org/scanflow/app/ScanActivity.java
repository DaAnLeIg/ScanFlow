package org.scanflow.app;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import androidx.activity.*;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.view.*;
import androidx.webkit.WebViewAssetLoader;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.appupdate.testing.FakeAppUpdateManager;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public final class ScanActivity extends ComponentActivity {
    static final String ORIGIN="https://appassets.androidplatform.net";
    WebView view;
    PermissionRequest camera;
    ValueCallback<Uri[]> picker;
    File pending;
    File exports;
    AppUpdateManager updates;
    FakeAppUpdateManager testUpdates;
    boolean foreground, outside, checking, updateFlow;
    int checkGeneration;
    final ActivityResultLauncher<IntentSenderRequest> updateLauncher=registerForActivityResult(
        new ActivityResultContracts.StartIntentSenderForResult(), result->finishUpdate(result.getResultCode()));
    // WebView bridge methods run on a separate thread. Persist only the draft reference
    // and the original stop time; the pages themselves always remain in IndexedDB.
    static final Object draftLock=new Object();
    SharedPreferences background;
    String draftId="";
    long stoppedAt;
    final Export bridge=new Export();
    void message(String s){runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show());}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        background=getSharedPreferences("pending-save",MODE_PRIVATE);
        if((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0 &&
            getIntent().getBooleanExtra("verifyScan",false)){
            testUpdates=new FakeAppUpdateManager(this);
            testUpdates.setUpdateNotAvailable();
            updates=testUpdates;
        }
        exports=new File(getCacheDir(),"exports");
        exports.mkdirs();
        File[] dirs=exports.listFiles();
        if(dirs!=null)for(File dir:dirs)if(dir.lastModified()<System.currentTimeMillis()-86400000L){
            File[] files=dir.listFiles();
            if(files!=null)for(File f:files)f.delete();
            dir.delete();
        }
        view=new WebView(this);
        var frame=new android.widget.FrameLayout(this);
        frame.addView(view);
        setContentView(frame);
        ViewCompat.setOnApplyWindowInsetsListener(frame,(v,i)->{
            var b=i.getInsets(WindowInsetsCompat.Type.systemBars()|WindowInsetsCompat.Type.displayCutout()|WindowInsetsCompat.Type.ime());
            v.setPadding(b.left,b.top,b.right,b.bottom);return i;
        });
        WebSettings prefs=view.getSettings();
        prefs.setJavaScriptEnabled(true);
        prefs.setDomStorageEnabled(true);
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        prefs.setBlockNetworkLoads(true);
        prefs.setMediaPlaybackRequiresUserGesture(false);
        var assets=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        view.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){
                if((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)==0)return;
                v.postDelayed(()->v.evaluateJavascript("JSON.stringify([document.body.classList.contains('studio'),document.querySelector('.version')?.innerText,document.getElementById('cameraBtn')?.offsetWidth>0,document.getElementById('search4')?.offsetWidth>0,typeof ScanExport,document.documentElement.scrollWidth<=innerWidth])",x->android.util.Log.i("ScanSmoke",x)),3500);
                if(getIntent().getBooleanExtra("verifyScan",false)){
                    v.postDelayed(()->{
                        v.evaluateJavascript("(()=>{const t=document.createElement('script');t.src='./check-scan.js';document.head.append(t)})()",null);
                        pollScanCheck(v,90);
                    },8000);
                }
            }
            boolean readyLogged;
            private void pollScanCheck(WebView v,int left){
                v.postDelayed(()->v.evaluateJavascript("window.scanCheck || null",x->{
                    if(x!=null&&!"null".equals(x)){
                        boolean ready=x.contains("READY");
                        if(!ready||!readyLogged)android.util.Log.i("ScanCheck",x);
                        if(!ready)return;
                        readyLogged=true;
                    }
                    if(left>0)pollScanCheck(v,left-1);
                }),1500);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if(!u.toString().startsWith(ORIGIN+"/assets/"))return null;
                var response=assets.shouldInterceptRequest(u);
                if(response!=null){
                    String path=u.getPath();
                    if(path.endsWith(".mjs")||path.endsWith(".js"))response.setMimeType("application/javascript");
                    if(path.endsWith(".wasm"))response.setMimeType("application/wasm");
                }
                return response;
            }
        });
        view.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!ORIGIN.equals(r.getOrigin().getScheme()+"://"+r.getOrigin().getAuthority())||
                   !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)||camera!=null){r.deny();return;}
                camera=r;
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)answer(true);
                else requestPermissions(new String[]{Manifest.permission.CAMERA},11);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(picker!=null)return false;
                picker=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                  .setType(Arrays.equals(p.getAcceptTypes(),new String[]{"image/*"})?"image/*":"*/*")
                  .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                try{startActivityForResult(i,12);}catch(Exception e){picker=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        view.addJavascriptInterface(bridge,"ScanExport");
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true){
            @Override public void handleOnBackPressed(){
                view.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(!d)return false;if(d.id==='cameraDialog')document.getElementById('closeCamera').click();else if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();return true})()",x->{if("false".equals(x))moveTaskToBack(true);});
            }
        });
        view.loadUrl(ORIGIN+"/assets/index.html");
    }
    boolean alive(){return view!=null&&!isDestroyed()&&!isFinishing();}
    void updateStatus(String code,String text){
        if(alive())view.evaluateJavascript("window.scanUpdateStatus?.("+JSONObject.quote(code)+","+JSONObject.quote(text)+")",null);
    }
    void launchOutside(Intent intent){
        startActivity(intent);
        outside=true;
    }
    void openStore(){
        if(!alive()||updateFlow)return;
        if(!foreground||outside){
            updateStatus("cancelled","Проверка прервана. Нажми «Обновить» ещё раз.");
            return;
        }
        Uri page=Uri.parse("https://play.google.com/store/apps/details?id="+getPackageName());
        try{
            launchOutside(new Intent(Intent.ACTION_VIEW,page).setPackage("com.android.vending"));
            updateStatus("store","Проверь обновление на странице ScanFlow в Google Play.");
        }catch(ActivityNotFoundException | SecurityException e){
            updateStatus("failed","Не удалось открыть Google Play на этом устройстве.");
        }
    }
    void finishUpdate(int result){
        updateFlow=false;
        if(result==RESULT_CANCELED)updateStatus("cancelled","Обновление отменено.");
        else if(result==RESULT_OK)updateStatus("accepted","Google Play продолжает установку.");
        else updateStatus("failed","Google Play не удалось установить обновление. Повтори попытку.");
    }
    void queryUpdates(boolean requested){
        if(!alive()||updateFlow||checking)return;
        if(!foreground||outside){
            if(requested)updateStatus("cancelled","Проверка прервана. Нажми «Обновить» ещё раз.");
            return;
        }
        // A tap supersedes an earlier passive resume check, never an active Play dialog.
        int generation=++checkGeneration;
        checking=requested;
        if(requested){
            updateStatus("checking","Проверяю обновления в Google Play…");
            view.postDelayed(()->{
                if(generation!=checkGeneration||!checking||!alive())return;
                ++checkGeneration;
                checking=false;
                updateStatus("failed","Google Play не ответил. Проверь подключение и повтори попытку.");
            },30000);
        }
        try{
            if(updates==null)updates=AppUpdateManagerFactory.create(this);
            updates.getAppUpdateInfo().addOnCompleteListener(task->{
                if(generation!=checkGeneration||!alive())return;
                checking=false;
                if(!foreground||outside||!task.isSuccessful()){
                    if(requested)updateStatus("failed","Не удалось проверить обновления. Открой Google Play или попробуй ещё раз.");
                    return;
                }
                var info=task.getResult();
                int state=info.updateAvailability();
                boolean resume=state==UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
                if(!requested&&!resume)return;
                if(state==UpdateAvailability.UPDATE_NOT_AVAILABLE){
                    updateStatus("current","Google Play не предлагает обновлений для этого устройства.");
                    if(testUpdates!=null)testUpdates.setUpdateAvailable(9999,AppUpdateType.IMMEDIATE);
                    return;
                }
                if(!resume&&state!=UpdateAvailability.UPDATE_AVAILABLE){
                    updateStatus("failed","Google Play не подтвердил наличие обновления. Повтори попытку.");
                    return;
                }
                if(!resume&&!info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)){
                    openStore();
                    return;
                }
                updateFlow=true;
                try{
                    if(!updates.startUpdateFlowForResult(info,updateLauncher,
                            AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build())){
                        updateFlow=false;
                        if(requested)openStore();
                        return;
                    }
                    updateStatus("launching","Подтверди обновление в Google Play.");
                    if(testUpdates!=null&&testUpdates.isImmediateFlowVisible()){
                        // The official fake shows no real UI and delivers no Activity result.
                        testUpdates.userRejectsUpdate();
                        finishUpdate(RESULT_CANCELED);
                        android.util.Log.i("ScanUpdate","PASS current -> immediate -> cancelled");
                    }
                }catch(Exception e){
                    updateFlow=false;
                    if(requested)updateStatus("failed","Не удалось запустить обновление через Google Play.");
                }
            });
        }catch(RuntimeException e){
            checking=false;
            if(requested)updateStatus("failed","Не удалось подключиться к Google Play.");
        }
    }
    // Called with draftLock held. Repeated background events keep the first timestamp.
    boolean markDraft(){
        if(stoppedAt==0||draftId.isEmpty()||draftId.equals(background.getString("id","")))return false;
        background.edit().putString("id",draftId).putLong("time",stoppedAt).apply();
        return true;
    }
    void notifyBackground(){
        if(!alive())return;
        String request=bridge.pendingBackground();
        if(!"null".equals(request))view.evaluateJavascript("(()=>{const r="+request+";window.scanBackground?.(r.id,r.time)})()",null);
    }
    @Override protected void onStop(){
        if(!isChangingConfigurations()&&camera==null&&picker==null&&pending==null&&!outside&&!updateFlow){
            synchronized(draftLock){
                stoppedAt=System.currentTimeMillis();
                markDraft();
            }
            notifyBackground();
        }
        super.onStop();
    }
    @Override protected void onPause(){
        foreground=false;
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        foreground=true;
        outside=false;
        synchronized(draftLock){stoppedAt=0;}
        notifyBackground();
        queryUpdates(false);
    }
    void answer(boolean yes){
        if(camera==null)return;
        if(yes)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else camera.deny();
        camera=null;
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(code==11)answer(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==12&&picker!=null){
            var cb=picker;picker=null;
            var uris=WebChromeClient.FileChooserParams.parseResult(result,data);
            // Android document providers can return a multi-selection only in ClipData.
            ClipData clip=result==RESULT_OK&&data!=null?data.getClipData():null;
            if(clip!=null&&clip.getItemCount()>0){
                uris=new Uri[clip.getItemCount()];
                for(int n=0;n<uris.length;n++)uris[n]=clip.getItemAt(n).getUri();
            }
            if(uris!=null)for(Uri u:uris)if(u==null||!"content".equals(u.getScheme())||(getPackageName()+".files").equals(u.getAuthority())){uris=null;break;}
            cb.onReceiveValue(uris);
        }
        if(code==13&&pending!=null){
            File f=pending;pending=null;
            if(result!=RESULT_OK||data==null||data.getData()==null){f.delete();return;}
            new Thread(()->{
                try(InputStream in=new FileInputStream(f);OutputStream out=getContentResolver().openOutputStream(data.getData(),"w")){
                    byte[] buf=new byte[65536];int n;
                    while((n=in.read(buf))!=-1)out.write(buf,0,n);
                }catch(Exception e){message("Не удалось записать файл");return;}
                finally{f.delete();}
                message("Файл сохранён");
            }).start();
        }
    }
    void deliver(File f,String type,boolean share){
        try{
            if(share){
                Uri uri=FileProvider.getUriForFile(this,getPackageName()+".files",f);
                launchOutside(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),"Поделиться"));
            }else{
                if(pending!=null)throw new IOException();
                pending=f;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE,f.getName()),13);
            }
        }catch(Exception e){if(pending==f)pending=null;f.delete();message("Не удалось открыть меню Android");}
    }
    public final class Export {
        File file;FileOutputStream stream;
        @JavascriptInterface public void checkForUpdate(){runOnUiThread(()->queryUpdates(true));}
        @JavascriptInterface public void openPlayStore(){runOnUiThread(ScanActivity.this::openStore);}
        @JavascriptInterface public void setDraftId(String id){
            synchronized(draftLock){
                draftId=id==null?"":id;
                if(!markDraft())return;
            }
            runOnUiThread(ScanActivity.this::notifyBackground);
        }
        @JavascriptInterface public String pendingBackground(){
            synchronized(draftLock){
                String id=background.getString("id","");
                if(id.isEmpty())return "null";
                return "{\"id\":"+JSONObject.quote(id)+",\"time\":"+background.getLong("time",0)+"}";
            }
        }
        @JavascriptInterface public void finishBackground(String id,double time){
            synchronized(draftLock){
                if(id==null||!id.equals(background.getString("id",""))||time!=background.getLong("time",0))return;
                background.edit().remove("id").remove("time").apply();
                stoppedAt=0;
            }
        }
        @JavascriptInterface public void openPrivacyPolicy(){
            runOnUiThread(()->{
                try{launchOutside(new Intent(Intent.ACTION_VIEW,Uri.parse("https://daanleig.github.io/ScanFlow/privacy-android.html#ru")));}
                catch(ActivityNotFoundException | SecurityException e){message("Не удалось открыть браузер.");}
            });
        }
        @JavascriptInterface public void shareApp(){
            runOnUiThread(()->{
                try{launchOutside(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,"https://daanleig.github.io/ScanFlow/"),"ScanFlow"));}
                catch(ActivityNotFoundException | SecurityException e){message("Не удалось открыть меню Android");}
            });
        }
        @JavascriptInterface public synchronized boolean begin(String name){
            if(file!=null||!name.equals(new File(name).getName())||name.equals(".")||name.equals("..")||name.isEmpty())return false;
            try{
                File dir=new File(exports,UUID.randomUUID().toString());if(!dir.mkdir())return false;
                file=new File(dir,name);stream=new FileOutputStream(file);return true;
            }catch(Exception e){abort();return false;}
        }
        @JavascriptInterface public synchronized boolean chunk(String b){
            try{stream.write(Base64.decode(b,Base64.DEFAULT));return true;}catch(Exception e){abort();return false;}
        }
        @JavascriptInterface public synchronized boolean finish(String type,boolean share){
            try{
                stream.close();File done=file;file=null;stream=null;
                runOnUiThread(()->deliver(done,type,share));return true;
            }catch(Exception e){abort();return false;}
        }
        @JavascriptInterface public synchronized void abort(){
            try{if(stream!=null)stream.close();}catch(Exception ignored){}
            if(file!=null)file.delete();file=null;stream=null;
        }
    }
    @Override protected void onDestroy(){++checkGeneration;bridge.abort();view.destroy();view=null;super.onDestroy();}
}
