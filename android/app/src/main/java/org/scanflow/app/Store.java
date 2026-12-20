package org.scanflow.app;
import android.app.ActivityManager;
import android.content.Context;
import android.os.StatFs;
import android.util.AtomicFile;
import androidx.work.*;
import org.json.JSONObject;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

final class Store {
    static final long MB=1024L*1024;
    static File root(Context c){File f=new File(c.getFilesDir(),"batches");f.mkdirs();return f;}
    static String batch(Context c){return c.getSharedPreferences("scan",0).getString("batch","first");}
    static File dir(Context c,String id){File f=new File(root(c),id);f.mkdirs();return f;}
    static File current(Context c){return dir(c,batch(c));}
    static File[] shots(File batch){File[] f=batch.listFiles(x->x.isDirectory()&&x.getName().matches("[0-9]{4}")&&new File(x,"original").isFile());if(f==null)return new File[0];Arrays.sort(f,Comparator.comparing(File::getName));return f;}
    static int limit(Context c){return c.getSharedPreferences("scan",0).getInt("limit",200);}
    static long free(Context c){return new StatFs(c.getFilesDir().getPath()).getAvailableBytes();}
    static ActivityManager.MemoryInfo memory(Context c){ActivityManager.MemoryInfo m=new ActivityManager.MemoryInfo();((ActivityManager)c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m);return m;}
    static boolean canExtend(Context c){File[] fs=shots(current(c));long bytes=0;for(File f:fs)bytes+=new File(f,"original").length();ActivityManager.MemoryInfo m=memory(c);return fs.length>=200&&limit(c)==200&&free(c)>Math.max(100*MB,bytes/Math.max(1,fs.length)*300)+128*MB&&!m.lowMemory&&m.availMem>256*MB;}
    static JSONObject read(File f){try(FileInputStream in=new AtomicFile(f).openRead()){ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);return new JSONObject(new String(out.toByteArray(),java.nio.charset.StandardCharsets.UTF_8));}catch(Exception e){return new JSONObject();}}
    static void write(File f,JSONObject obj)throws Exception{AtomicFile a=new AtomicFile(f);FileOutputStream out=a.startWrite();try{out.write(obj.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));a.finishWrite(out);}catch(Exception e){a.failWrite(out);throw e;}}
    static void copy(InputStream in,File dest)throws IOException{AtomicFile a=new AtomicFile(dest);FileOutputStream out=a.startWrite();try{byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);a.finishWrite(out);}catch(IOException e){a.failWrite(out);throw e;}}
    static void enqueue(Context c,String batch,String shot){Data d=new Data.Builder().putString("batch",batch).putString("shot",shot).build();OneTimeWorkRequest req=new OneTimeWorkRequest.Builder(ScanWorker.class).setInputData(d).setBackoffCriteria(BackoffPolicy.LINEAR,60,TimeUnit.SECONDS).addTag("scan-"+batch+"-"+shot).build();WorkManager.getInstance(c).enqueueUniqueWork("scan-"+batch,ExistingWorkPolicy.APPEND_OR_REPLACE,req);}
    static void recover(Context c){File[] batches=root(c).listFiles(File::isDirectory);if(batches==null)return;for(File b:batches)for(File f:shots(b)){String state=read(new File(f,"state.json")).optString("state","queued");if(state.equals("queued")||state.equals("processing"))enqueue(c,b.getName(),f.getName());}}
    static void newBatch(Context c){c.getSharedPreferences("scan",0).edit().putString("batch",UUID.randomUUID().toString()).putInt("limit",200).apply();}
}
