using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace Practice {
  // Deliberately narrow JSON protocol. There is no coordinate or shell
  // command field coming from the log reader.
  sealed class Frame {
    public string profile {get;set;}
    public string strategy {get;set;}
    public string strategyId {get;set;}
    public string branch {get;set;}
    public string state {get;set;}
    public string reason {get;set;}
    public int round {get;set;}
    public string roundLabel {get;set;}
    public int? rank {get;set;}
    public bool estimated {get;set;}
    public int index {get;set;}
    public int age {get;set;}
    public int remaining {get;set;}
    public string result {get;set;}
    public string ack {get;set;}
    public int? score {get;set;}
    public bool won {get;set;}
    public string action {get;set;}
    public int type {get;set;}
    public string[] hand {get;set;}
    public string wind {get;set;}
    public int position {get;set;}
    public string tile {get;set;}
    public string name {get;set;}
    public string[] own {get;set;}
    public int combo {get;set;}
    public string[][] choices {get;set;}
    public int[] legal {get;set;}
    public double ms {get;set;}
    public bool separate {get;set;}
    public string eventKind {get;set;}
    public string file {get;set;}
    public string html {get;set;}
    public int total {get;set;}
    public int matched {get;set;}
    public int unclear {get;set;}
    public bool Same(Frame other) {
      return other.state=="turn" && state=="turn" && other.round==round && other.index==index &&
        other.position==position && other.type==type && other.tile==tile && other.combo==combo && other.branch==branch;
    }
    public string Move {
      get {
        string desc=position>0 ? string.Format("{0} {1}（第 {2} 张）",action,name,position)
          : action + ((own!=null && own.Length>0)?" "+string.Join(" ",own):"");
        string who=String.IsNullOrEmpty(branch)?"":" · "+branch;
        return string.Format("{0} · {1}家{5} · #{2}  {3}    {4:0.0} ms",roundLabel,wind,index,desc,ms,who);
      }
    }
  }
  sealed class Bridge : IDisposable {
    Process engine;
    string activeStrategy;
    JavaScriptSerializer parser=new JavaScriptSerializer {MaxJsonLength=16384,RecursionLimit=12};
    public Bridge(bool resume,bool checkModel=false) {
      string home=AppDomain.CurrentDomain.BaseDirectory;
#if PORTABLE
      string node=Path.GetFullPath(Path.Combine(home,"..","runtime","node.exe"));
      Safety.Need(File.Exists(node),"缺少便携运行时，请完整解压 Windows 包");
      using(var stream=File.OpenRead(node))
      using(var sha=System.Security.Cryptography.SHA256.Create()) {
        Safety.Need(BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","")==
          "E3BE0545990C90995D7BF3A7AF5D64AF1F2E0FC1BBD9B79C27F7ABC1E9676E50","便携 Node.js 校验失败");
      }
#else
      string node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
      Safety.Need(File.Exists(node),"请先安装 Windows 64 位 Node.js 20 或更新版本（默认目录）");
#endif
      Safety.Need(File.Exists(Path.Combine(home,"decision.cjs")),"缺少配套的 decision.cjs，请完整解压");
      var args=new ProcessStartInfo {
        FileName=node,Arguments="decision.cjs"+(Program.Ranked?" --ranked":"")+(Program.East?" --silver-east":"")+
          (Program.Sanma?" --silver-sanma":"")+(Program.Rejoin?" --silver-rejoin":"")+
          (resume?" --resume":"")+(checkModel?" --check-model":""),WorkingDirectory=home,
        UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,
        RedirectStandardOutput=true,StandardOutputEncoding=new UTF8Encoding(false),
        RedirectStandardError=true,StandardErrorEncoding=new UTF8Encoding(false)
      };
      args.EnvironmentVariables.Remove("NODE_OPTIONS");
      args.EnvironmentVariables.Remove("NODE_PATH");
      engine=Process.Start(args);
      engine.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs e){};
      engine.BeginErrorReadLine();
    }
    public Frame Read(bool review=false,bool sent=false,bool waitChi=false) {
      int limit=review?45000:4500;
      var timer=Stopwatch.StartNew();
      while(timer.ElapsedMilliseconds<limit) {
        Safety.Check();
        Safety.Need(!engine.HasExited,"本地决策进程退出");
        long requested=timer.ElapsedMilliseconds;
        engine.StandardInput.WriteLine(review?"review":waitChi?"wait-chi":sent?"sent":"poll");
        sent=false;waitChi=false;
        engine.StandardInput.Flush();
        var response=engine.StandardOutput.ReadLineAsync();
        while(!response.Wait(20)) {
          Safety.Check();
          Safety.Need(timer.ElapsedMilliseconds<limit,"本地决策响应超时");
        }
        string json=response.Result;
        Safety.Need(!string.IsNullOrWhiteSpace(json),"未收到本地决策结果");
        var f=parser.Deserialize<Frame>(json);
        Safety.Need(f!=null && f.state!=null,"无法识别策略结果");
        string profile=Program.Sanma?(Program.Rejoin?"silver-sanma-rejoin":"silver-sanma"):
          Program.Rejoin?"silver-rejoin":Program.East?"silver-east":Program.Ranked?"ranked-south":"practice";
        Safety.Need(f.profile==profile,"助手与决策模块版本不配套，请使用同一压缩包的文件");
        if (f.state=="turn" && Program.Ranked)
          f.remaining-=(int)(timer.ElapsedMilliseconds-requested);
        if (f.state=="busy") { Safety.Pause(40);continue; }
        Safety.Need(f.state!="stop",f.reason??"策略停止");
        if(Program.Ranked) {
          Safety.Need(Program.Sanma==(f.strategyId=="mortal3p"),"三麻和四麻策略不匹配");
          Safety.Need(!Program.East||f.strategyId=="582500","四人东测试只使用 Mortal 582500");
          Safety.Need(!Program.Rejoin||Program.Sanma||f.strategyId=="582500"||f.strategyId=="mix50","四人南续接仅支持 582500 或五五混合");
          if(f.state=="turn")Safety.Need(f.strategyId=="mix50" ? f.branch=="原版"||f.branch=="582500" :
            String.IsNullOrEmpty(f.branch),"未能核对本次决策来源");
          Safety.Need(!String.IsNullOrEmpty(f.strategyId) && !String.IsNullOrEmpty(f.strategy),
            "决策模块未标明策略，请使用同一压缩包的程序和决策模块");
          if(activeStrategy==null) {
            activeStrategy=f.strategyId;
            Log.Say("本桌策略 · "+f.strategy+" · 已通过推理自检");
          }
          Safety.Need(activeStrategy==f.strategyId,"运行中策略发生变化，已停止");
        }
        return f;
      }
      throw new Halt("读取牌谱超时");
    }
    public void Dispose() {
      if (engine==null) return;
      try {engine.StandardInput.Close();if(!engine.WaitForExit(900)) engine.Kill();}
      catch(InvalidOperationException) {} catch(IOException) {}
      finally {engine.Dispose();}
    }
  }
}
