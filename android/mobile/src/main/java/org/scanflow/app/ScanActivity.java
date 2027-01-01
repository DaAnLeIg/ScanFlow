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
import androidx.core.content.FileProvider;
import androidx.core.view.*;
import androidx.webkit.WebViewAssetLoader;
import java.io.*;
import java.util.*;

public final class ScanActivity extends ComponentActivity {
    static final String ORIGIN="https://appassets.androidplatform.net";
    WebView view;
    PermissionRequest camera;
    ValueCallback<Uri[]> picker;
    File pending;
    File exports;
    final Export bridge=new Export();
    void message(String s){runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show());}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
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
            private void pollScanCheck(WebView v,int left){
                v.postDelayed(()->v.evaluateJavascript("window.scanCheck || null",x->{
                    if(x!=null&&!"null".equals(x))android.util.Log.i("ScanCheck",x);
                    else if(left>0)pollScanCheck(v,left-1);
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
                startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),"Поделиться"));
            }else{
                if(pending!=null)throw new IOException();
                pending=f;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE,f.getName()),13);
            }
        }catch(Exception e){if(pending==f)pending=null;f.delete();message("Не удалось открыть меню Android");}
    }
    public final class Export {
        File file;FileOutputStream stream;
        @JavascriptInterface public void shareApp(){
            runOnUiThread(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,"https://daanleig.github.io/ScanFlow/"),"ScanFlow")));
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
    @Override protected void onDestroy(){bridge.abort();view.destroy();super.onDestroy();}
}
