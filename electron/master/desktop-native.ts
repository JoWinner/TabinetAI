// Fixed, bundled native source. Model parameters are JSON data, never executable code.
export const desktopNative = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase,System.Web.Extensions
$source = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Web.Script.Serialization;
using System.Windows.Automation;

public static class TabinetDesktop {
 static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 1048576 };
 static readonly string Session = Guid.NewGuid().ToString("N");
 static bool DeliveryStarted;
 static readonly Dictionary<string, Window> Windows = new Dictionary<string, Window>();
 static readonly Dictionary<string, Target> Targets = new Dictionary<string, Target>();
 sealed class Window {
  public string Id, Native, Runtime, Start; public int Pid; public AutomationElement Element; public volatile bool Closed;
  public readonly object Gate = new object(); public long Epoch;
 }
 sealed class Target { public Window Window; public AutomationElement Element; public string Runtime, Fingerprint; public long Epoch; }
 static string Short(string value, int maximum) { return (value ?? "").Length > maximum ? value.Substring(0, maximum) : value ?? ""; }
 static string Runtime(AutomationElement element) { return String.Join(".", element.GetRuntimeId()); }
 static string Start(int pid) { using(var process=Process.GetProcessById(pid)) return process.StartTime.ToUniversalTime().Ticks.ToString(CultureInfo.InvariantCulture); }
 static string Name(AutomationElement element) {
  var c=element.Current;
  if(c.IsPassword) return "Password field";
  object pattern;
  if(c.ControlType==ControlType.Edit || c.ControlType==ControlType.Document || c.ControlType==ControlType.ComboBox || element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))
   return Short(c.AutomationId,160);
  if(c.ControlType==ControlType.Window || c.ControlType==ControlType.Pane || c.ControlType==ControlType.Group) return Short(c.AutomationId,160);
  return Short(String.IsNullOrWhiteSpace(c.Name)?c.AutomationId:c.Name,160);
 }
 static string Fingerprint(AutomationElement element) {
  var c=element.Current;
  return Json.Serialize(new object[]{Runtime(element),c.ProcessId,c.NativeWindowHandle,c.ControlType.Id,c.AutomationId,c.ClassName,Name(element),c.IsPassword,c.IsEnabled});
 }
 static string Role(AutomationElement element) {
  var type=element.Current.ControlType;
  if(type==ControlType.Button) return "button";
  if(type==ControlType.Edit || type==ControlType.Document) return "textbox";
  if(type==ControlType.ComboBox) return "combobox";
  if(type==ControlType.List) return "listbox";
  if(type==ControlType.ListItem) return "option";
  if(type==ControlType.CheckBox) return "checkbox";
  if(type==ControlType.RadioButton) return "radio";
  if(type==ControlType.Hyperlink) return "link";
  if(type==ControlType.TabItem) return "tab";
  if(type==ControlType.MenuItem) return "menuitem";
  return "region";
 }
 static bool IsControl(AutomationElement element) {
  object pattern;
  return element.Current.IsPassword || element.TryGetCurrentPattern(InvokePattern.Pattern,out pattern) || element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern) || element.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern) || element.TryGetCurrentPattern(ScrollPattern.Pattern,out pattern) || element.TryGetCurrentPattern(TogglePattern.Pattern,out pattern) || element.TryGetCurrentPattern(ExpandCollapsePattern.Pattern,out pattern);
 }
 static void Track(Window window) {
  Automation.AddAutomationEventHandler(WindowPattern.WindowClosedEvent,window.Element,TreeScope.Element,(sender,args)=>{ window.Closed=true; });
  Automation.AddStructureChangedEventHandler(window.Element,TreeScope.Subtree,(sender,args)=>{
   lock(window.Gate) {
    // Retire the entire observed generation on removals. UIA runtime IDs may
    // be recycled, including IDs belonging to descendants of a removed node.
    if(args.StructureChangeType==StructureChangeType.ChildRemoved || args.StructureChangeType==StructureChangeType.ChildrenInvalidated || args.StructureChangeType==StructureChangeType.ChildrenBulkRemoved) window.Epoch++;
   }
  });
 }
 static object ListWindows() {
  var result=new List<object>();
  var children=AutomationElement.RootElement.FindAll(TreeScope.Children,Condition.TrueCondition);
  for(int i=0;i<children.Count && result.Count<120;i++) {
   try {
    var element=children[i]; var c=element.Current;
    if(c.NativeWindowHandle==0 || c.IsOffscreen || !c.IsEnabled || String.IsNullOrWhiteSpace(c.Name) || c.ProcessId==Process.GetCurrentProcess().Id) continue;
    string native=c.NativeWindowHandle.ToString(CultureInfo.InvariantCulture), start=Start(c.ProcessId), runtime=Runtime(element);
    Window window=Windows.Values.FirstOrDefault(candidate=>!candidate.Closed && candidate.Native==native && candidate.Pid==c.ProcessId && candidate.Start==start && candidate.Runtime==runtime);
    if(window==null) {
     string id=Session+":"+Guid.NewGuid().ToString("N")+":"+native+":"+c.ProcessId+":"+start;
     window=new Window{Id=id,Native=native,Start=start,Pid=c.ProcessId,Element=element,Runtime=runtime};
     Track(window); Windows.Add(id,window);
    }
    using(var process=Process.GetProcessById(c.ProcessId)) result.Add(new { id=window.Id,title=Short(c.Name,240),application=Short(process.ProcessName,120) });
   } catch { }
  }
  return result;
 }
 static Window ResolveWindow(string id) {
  Window window;
  if(!Windows.TryGetValue(id,out window)) throw new Exception("The selected desktop window is stale. Choose it again from the window list.");
  try {
   var c=window.Element.Current;
   if(window.Closed || c.NativeWindowHandle.ToString(CultureInfo.InvariantCulture)!=window.Native || c.ProcessId!=window.Pid || Start(c.ProcessId)!=window.Start || Runtime(window.Element)!=window.Runtime || c.IsOffscreen)
    throw new Exception();
   return window;
  } catch { throw new Exception("The selected desktop window changed, closed, or is unavailable. Choose it again."); }
 }
 static bool Inside(AutomationElement element, Window window) {
  for(int i=0;i<64 && element!=null;i++) {
   if(Automation.Compare(element,window.Element)) return true;
   element=TreeWalker.RawViewWalker.GetParent(element);
  }
  return false;
 }
 static Target ResolveTarget(Window window,string selector) {
  Target target;
  if(!Targets.TryGetValue(selector,out target) || target.Window!=window) throw new Exception("The observed desktop control is stale or was not observed in this window.");
  try {
   lock(window.Gate) {
    if(target.Epoch!=window.Epoch) throw new Exception();
   }
   if(Runtime(target.Element)!=target.Runtime || Fingerprint(target.Element)!=target.Fingerprint || !Inside(target.Element,window) || target.Element.Current.IsOffscreen || !target.Element.Current.IsEnabled) throw new Exception();
   return target;
  } catch { throw new Exception("The observed desktop control changed, is stale, or is unavailable. Inspect the window again."); }
 }
 static string Bind(Window window, AutomationElement element) {
  string runtime=Runtime(element), fingerprint=Fingerprint(element);
  lock(window.Gate) {
   foreach(var pair in Targets) if(pair.Value.Window==window && pair.Value.Runtime==runtime && pair.Value.Fingerprint==fingerprint && pair.Value.Epoch==window.Epoch) return pair.Key;
   // Evicted tokens stay invalid; there is never a fallback search by label.
   if(Targets.Count>=10000) Targets.Remove(Targets.Keys.First());
   string id="tabinet-uia:"+Guid.NewGuid().ToString("N");
   Targets.Add(id,new Target{Window=window,Element=element,Runtime=runtime,Fingerprint=fingerprint,Epoch=window.Epoch});
   return id;
  }
 }
 static object Observe(Window window) {
  var controls=new List<object>(); var facts=new List<object>(); var text=new List<string>(); int textLength=0, visited=0; bool complete=true; var reasons=new HashSet<string>();
  var queue=new Queue<Tuple<AutomationElement,int>>(); queue.Enqueue(Tuple.Create(window.Element,0));
  while(queue.Count>0 && visited++<700) {
   var item=queue.Dequeue(); var element=item.Item1;
   try {
    var c=element.Current;
    if(c.IsOffscreen) continue;
    bool password=c.IsPassword;
    string name=Name(element);
    bool control=IsControl(element);
    string selector=(control || c.ControlType==ControlType.Text)?Bind(window,element):"";
    object scrollPattern;
    string inputType=password?"password":(Role(element)=="textbox"?"text":(element.TryGetCurrentPattern(ScrollPattern.Pattern,out scrollPattern)?"scrollable":""));
    if(control && controls.Count<180) controls.Add(new{tag="native",role=Role(element),name=name,selector=selector,href="",inputType=inputType});
    else if(control) { complete=false; reasons.Add("The native control presentation was truncated."); }
    if(!password && c.ControlType==ControlType.Text && name.Length>0 && facts.Count<200 && textLength<14000) {
     text.Add(name); textLength+=name.Length; facts.Add(new{selector=selector,text=name});
    }
    else if(!password && c.ControlType==ControlType.Text && name.Length>0) { complete=false; reasons.Add("The native text presentation was truncated."); }
    // Never inspect password/editable descendants or text/value patterns.
    if(password || c.ControlType==ControlType.Edit || c.ControlType==ControlType.Document) { reasons.Add("Private editable descendants are excluded."); continue; }
    if(item.Item2>=18) { if(TreeWalker.ControlViewWalker.GetFirstChild(element)!=null) { complete=false; reasons.Add("The native depth budget was reached."); } continue; }
    var child=TreeWalker.ControlViewWalker.GetFirstChild(element);
    for(int n=0;child!=null && n<220 && queue.Count<700;n++) { queue.Enqueue(Tuple.Create(child,item.Item2+1)); child=TreeWalker.ControlViewWalker.GetNextSibling(child); }
    if(child!=null) { complete=false; reasons.Add("The native child observation budget was reached."); }
   } catch(ElementNotAvailableException) { complete=false; reasons.Add("A native element changed during observation."); }
  }
  if(queue.Count>0) { complete=false; reasons.Add("The native node observation budget was reached."); }
  return new {url="tabinet-desktop://window/"+Uri.EscapeDataString(window.Id),title=Short(window.Element.Current.Name,240),text=String.Join("\n",text),facts=facts,controls=controls,completeness=new{complete=complete,scope="desktop",reasons=reasons.ToArray(),controlsObserved=controls.Count}};
 }
 static string Get(Dictionary<string,object> request,string key) { object value; return request.TryGetValue(key,out value) && value!=null ? Convert.ToString(value,CultureInfo.InvariantCulture) : ""; }
 static object Handle(Dictionary<string,object> request) {
  string operation=Get(request,"operation");
  if(operation=="windows") return ListWindows();
  var window=ResolveWindow(Get(request,"window"));
  if(operation=="observe") return Observe(window);
  var target=ResolveTarget(window,Get(request,"target"));
  string fingerprint=target.Fingerprint; bool password=target.Element.Current.IsPassword;
  if(operation=="identity") return new {identity=window.Id+"/"+Get(request,"target")+"/"+fingerprint,name=Name(target.Element),password=password};
  if(operation!="perform") throw new Exception("Unsupported native operation.");
  if(Get(request,"expectedIdentity")!=window.Id+"/"+Get(request,"target")+"/"+fingerprint) throw new Exception("The desktop control identity changed. Inspect it again before acting.");
  if(password) throw new Exception("Password fields require the user's manual input.");
  var element=target.Element; object pattern; string action=Get(request,"type");
  if(action=="click") {
   if(element.TryGetCurrentPattern(InvokePattern.Pattern,out pattern)) { DeliveryStarted=true; ((InvokePattern)pattern).Invoke(); }
   else if(element.TryGetCurrentPattern(TogglePattern.Pattern,out pattern)) { DeliveryStarted=true; ((TogglePattern)pattern).Toggle(); }
   else if(element.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern)) { DeliveryStarted=true; ((SelectionItemPattern)pattern).Select(); }
   else if(element.TryGetCurrentPattern(ExpandCollapsePattern.Pattern,out pattern)) { var expand=(ExpandCollapsePattern)pattern; bool expanded=expand.Current.ExpandCollapseState==ExpandCollapseState.Expanded; DeliveryStarted=true; if(expanded) expand.Collapse(); else expand.Expand(); }
   else throw new Exception("This control exposes no supported native click pattern. Continue manually.");
  } else if(action=="type") {
   string value=Get(request,"text"); if(value.Length>12000) throw new Exception("Native text is too long.");
   if(!element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern) || ((ValuePattern)pattern).Current.IsReadOnly) throw new Exception("This control does not support native text entry. Continue manually.");
   DeliveryStarted=true; ((ValuePattern)pattern).SetValue(value);
   if(((ValuePattern)pattern).Current.Value!=value) throw new Exception("The native field did not confirm the requested value. Inspect its result before continuing.");
   return new{delivery="delivered_verified",scope="element_value"};
  } else if(action=="select") {
   string value=Get(request,"value");
   if(!element.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern) || (value.Length>0 && Name(element)!=value)) throw new Exception("Select the exact observed option; this option changed or lacks a selection pattern.");
   DeliveryStarted=true; ((SelectionItemPattern)pattern).Select();
   if(!((SelectionItemPattern)pattern).Current.IsSelected) throw new Exception("The native option did not confirm selection. Inspect its result before continuing.");
  } else if(action=="scroll") {
   string direction=Get(request,"direction");
   if(direction!="up" && direction!="down") throw new Exception("Unsupported native scroll direction.");
   if(!element.TryGetCurrentPattern(ScrollPattern.Pattern,out pattern)) throw new Exception("This control has no native scroll pattern. Continue manually.");
   DeliveryStarted=true; ((ScrollPattern)pattern).Scroll(ScrollAmount.NoAmount,direction=="up"?ScrollAmount.LargeDecrement:ScrollAmount.LargeIncrement);
  } else throw new Exception("Unsupported native action.");
  return new{delivery="delivered_unverified",scope="input_dispatch"};
 }
 [MTAThread] public static void Run() {
  Console.OutputEncoding=new System.Text.UTF8Encoding(false);
  string line;
  while((line=Console.ReadLine())!=null) {
   Dictionary<string,object> request=null;
   DeliveryStarted=false;
   try { request=Json.Deserialize<Dictionary<string,object>>(line); var result=Handle(request); Console.WriteLine(Json.Serialize(new{id=Get(request,"id"),result=result})); }
   catch(Exception) { Console.WriteLine(Json.Serialize(new{id=request==null?"":Get(request,"id"),error=DeliveryStarted?"The native action may have run. Inspect the application before continuing.":"The desktop window or control is stale, unavailable, unsupported, or requires manual password input. Inspect it again.",mayHaveRun=DeliveryStarted})); }
  }
  Automation.RemoveAllEventHandlers();
 }
}
'@
Add-Type -TypeDefinition $source -ReferencedAssemblies @([System.Windows.Automation.AutomationElement].Assembly.Location,[System.Windows.Automation.ControlType].Assembly.Location,[System.Windows.DependencyObject].Assembly.Location,[System.Web.Script.Serialization.JavaScriptSerializer].Assembly.Location,'System.Core')
[TabinetDesktop]::Run()
`;
