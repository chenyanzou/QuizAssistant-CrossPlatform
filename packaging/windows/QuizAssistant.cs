using System;
using System.IO;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class QuizWindow : Form {
 readonly WebView2 web = new WebView2();
 readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };
 readonly string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "QuizAssistant", "WebView2");
 public QuizWindow() {
  Text = "智能题库刷题助手"; Width = 1200; Height = 850; MinimumSize = new System.Drawing.Size(480, 600);
  web.Dock = DockStyle.Fill; Controls.Add(web); Shown += async (s,e) => {
   try {
    string args = null;
    var cli = Environment.GetCommandLineArgs();
    if(cli.Length == 3 && cli[1] == "--test-port") { int port; if(int.TryParse(cli[2],out port) && port>1024 && port<65536) args="--remote-debugging-port="+port; }
    var testProfile = args == null ? null : Environment.GetEnvironmentVariable("QUIZASSISTANT_TEST_PROFILE");
    var env = await CoreWebView2Environment.CreateAsync(null,String.IsNullOrEmpty(testProfile)?profile:Path.GetFullPath(testProfile),new CoreWebView2EnvironmentOptions(args));
    await web.EnsureCoreWebView2Async(env);
    web.CoreWebView2.SetVirtualHostNameToFolderMapping("quiz.local",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"web"),CoreWebView2HostResourceAccessKind.DenyCors);
    web.CoreWebView2.Settings.AreDevToolsEnabled = args != null;
    web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
    web.CoreWebView2.NavigationStarting += (sender,eventArgs) => { if(!eventArgs.Uri.StartsWith("https://quiz.local/",StringComparison.Ordinal)) eventArgs.Cancel = true; };
    web.CoreWebView2.NewWindowRequested += (sender,eventArgs) => { eventArgs.Handled = true; };
    web.CoreWebView2.WebMessageReceived += Receive;
    web.CoreWebView2.Navigate("https://quiz.local/index.html");
   } catch(Exception ex) {
    MessageBox.Show("无法启动："+ex.Message+"\n请安装 Microsoft Edge WebView2 Runtime 后重试。",Text);
    Close();
   }
  };
 }
 async void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
  if(!e.Source.StartsWith("https://quiz.local/",StringComparison.Ordinal))return;
  string id="";
  try {
   var message=json.Deserialize<Dictionary<string,object>>(e.TryGetWebMessageAsString());
   id=(string)message["id"];var payload=(Dictionary<string,object>)message["payload"];
   string action=(string)message["action"];
   if(action=="save") {
    using(var dialog=new SaveFileDialog { FileName=Path.GetFileName((string)payload["name"]),Filter="JSON 文件|*.json",DefaultExt="json" }) {
     if(dialog.ShowDialog(this)!=DialogResult.OK){Reply(id,new {cancelled=true});return;}
     File.WriteAllText(dialog.FileName,(string)payload["text"],new UTF8Encoding(false));Reply(id,new {saved=true});
    }
   } else if(action=="ai") {
    var uri=new Uri((string)payload["url"]);
    if((uri.Scheme!="https"&&uri.Scheme!="http")||!uri.AbsolutePath.EndsWith("/chat/completions")||uri.UserInfo.Length>0)throw new Exception("AI 地址不正确");
    using(var handler=new HttpClientHandler {AllowAutoRedirect=false}) using(var client=new HttpClient(handler)) {
     client.Timeout=TimeSpan.FromSeconds(85);
     client.MaxResponseContentBufferSize=4*1024*1024;
     var request=new HttpRequestMessage(HttpMethod.Post,uri);
     request.Content=new StringContent((string)payload["body"],Encoding.UTF8,"application/json");
     string auth=(string)payload["authorization"];if(auth.Length>0)request.Headers.TryAddWithoutValidation("Authorization",auth);
     var response=await client.SendAsync(request);
     var body=await response.Content.ReadAsStringAsync();
     if(body.Length>4*1024*1024)throw new Exception("AI 响应过大");
     Reply(id,new {status=(int)response.StatusCode,body=body});
    }
   } else throw new Exception("未知请求");
  } catch(Exception ex){Reply(id,new {error=ex.Message});}
 }
 void Reply(string id,object result){if(!IsDisposed && web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {id=id,result=result}));}
 [STAThread] public static void Main() {
  bool created;using(var mutex=new Mutex(true,"Local\\QuizAssistant-Desktop",out created)) {
   if(!created){MessageBox.Show("刷题助手已经运行，请切换到现有窗口。");return;}
   ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new QuizWindow());
  }
 }
}
