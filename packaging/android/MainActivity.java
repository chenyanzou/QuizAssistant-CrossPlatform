package com.chenyanzou.quizassistant;
import android.app.*;
import android.os.*;
import android.content.*;
import android.net.Uri;
import android.webkit.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

public class MainActivity extends Activity {
 WebView web; ValueCallback<Uri[]> chooser; String saveText,saveId;
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final ExecutorService fileWorker=Executors.newSingleThreadExecutor();
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  web=new WebView(this);LinearLayout root=new LinearLayout(this);
  // The root paints the area behind transparent system bars on edge-to-edge devices.
  root.setBackgroundColor(android.graphics.Color.WHITE);
  root.addView(web,new LinearLayout.LayoutParams(-1,-1));setContentView(root);
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|
        WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(i.left,i.top,i.right,i.bottom);
    return insets;
   });
  }
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setSupportMultipleWindows(false);
  web.addJavascriptInterface(new Bridge(),"QuizNative");
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !"quiz.local".equals(r.getUrl().getHost())||!"https".equals(r.getUrl().getScheme());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if(!"quiz.local".equals(r.getUrl().getHost()))return null;
    String path=r.getUrl().getPath().substring(1);if(path.isEmpty())path="index.html";
    try{if(path.contains(".."))throw new IOException();String mime=path.endsWith(".svg")?"image/svg+xml":path.endsWith(".css")?"text/css":(path.endsWith(".js")||path.endsWith(".cjs")||path.endsWith(".mjs"))?"application/javascript":(path.endsWith(".bcmap")||path.endsWith(".ttf")||path.endsWith(".pfb"))?"application/octet-stream":"text/html";return new WebResourceResponse(mime,mime.equals("application/octet-stream")?null:"UTF-8",getAssets().open("web/"+path));}
    catch(IOException e){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));}
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);
    try{startActivityForResult(intent,10);}catch(ActivityNotFoundException e){chooser.onReceiveValue(null);chooser=null;Toast.makeText(MainActivity.this,"未找到文件选择器",Toast.LENGTH_LONG).show();}return true;
   }
   @Override public boolean onJsAlert(WebView v,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,w)->result.confirm()).setOnCancelListener(d->result.cancel()).show();return true;}
   @Override public boolean onJsConfirm(WebView v,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,w)->result.confirm()).setNegativeButton("取消",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;}
  });
  web.loadUrl("https://quiz.local/index.html");
 }
 public class Bridge {
  @JavascriptInterface public void postMessage(String raw){
   try{
    JSONObject m=new JSONObject(raw),p=m.getJSONObject("payload");String id=m.getString("id"),action=m.getString("action");
    if("save".equals(action))runOnUiThread(()->{
     if(saveId!=null){reply(id,error("已有保存请求"));return;}
     saveId=id;saveText=p.optString("text");Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,p.optString("name","backup.json"));
     try{startActivityForResult(intent,11);}catch(Exception e){reply(id,error(e.getMessage()));saveId=null;saveText=null;}
    });
    else if("ai".equals(action))worker.execute(()->{
     HttpURLConnection c=null;
     try{
      URL url=new URL(p.getString("url"));if((!"https".equals(url.getProtocol())&&!"http".equals(url.getProtocol()))||!url.getPath().endsWith("/chat/completions")||url.getUserInfo()!=null)throw new IOException("AI 地址不正确");
      c=(HttpURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(75000);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json; charset=utf-8");c.setRequestProperty("Authorization",p.optString("authorization"));
      try(OutputStream out=c.getOutputStream()){out.write(p.getString("body").getBytes(StandardCharsets.UTF_8));}
      int status=c.getResponseCode();InputStream stream=status>=400?c.getErrorStream():c.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream();
      if(stream!=null)try(InputStream in=stream){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){bytes.write(b,0,n);if(bytes.size()>4*1024*1024)throw new IOException("AI 响应过大");}}
      reply(id,new JSONObject().put("status",status).put("body",bytes.toString("UTF-8")));
     }catch(Exception e){reply(id,error(e.getMessage()));}finally{if(c!=null)c.disconnect();}
    });else reply(id,error("未知请求"));
   }catch(Exception e){android.util.Log.e("QuizAssistant","Invalid bridge request");}
  }
 }
 JSONObject error(String message){JSONObject o=new JSONObject();try{o.put("error",message==null?"请求失败":message);}catch(Exception ignored){}return o;}
 void reply(String id,JSONObject result){runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())web.evaluateJavascript("quizNativeResult("+JSONObject.quote(id)+","+result.toString()+")",null);});}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);
  if(request==10&&chooser!=null){chooser.onReceiveValue(result==RESULT_OK&&data!=null?new Uri[]{data.getData()}:null);chooser=null;}
  if(request==11&&saveId!=null){final String id=saveId,text=saveText;saveId=null;saveText=null;
   if(result!=RESULT_OK||data==null){JSONObject o=new JSONObject();try{o.put("cancelled",true);}catch(Exception ignored){}reply(id,o);return;}
   final Uri uri=data.getData();fileWorker.execute(()->{try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException("无法写入文件");out.write(text.getBytes(StandardCharsets.UTF_8));JSONObject o=new JSONObject().put("saved",true);reply(id,o);}catch(Exception e){reply(id,error(e.getMessage()));}});
  }
 }
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){if(typeof quizState!=='undefined'&&quizState&&quizState.questions&&quizState.questions.length&&currentTab==='quiz'){saveQuizAndExit();}else{switchTab('dashboard');}})()",null);}
 @Override protected void onDestroy(){if(chooser!=null)chooser.onReceiveValue(null);worker.shutdownNow();fileWorker.shutdownNow();web.destroy();super.onDestroy();}
}
