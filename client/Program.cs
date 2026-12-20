using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace Practice {
  static class Log {
    public static bool Detail;
    static StreamWriter writer;
    public static void Open() {
      var dir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"运行记录");
      Directory.CreateDirectory(dir);
      var path=Path.Combine(dir,DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+".log");
      writer=new StreamWriter(path,false,new UTF8Encoding(true)){AutoFlush=true};
    }
    public static void Say(string text) {
      text=DateTime.Now.ToString("HH:mm:ss.fff")+"  "+text;
      Console.WriteLine(text);
      if(writer!=null)writer.WriteLine(text);
    }
    public static void Trace(string text) {if(Detail) Say(text);}
    public static void Close(){ if(writer!=null)writer.Dispose(); }
  }

  sealed class Player {
    readonly Bridge bridge;
    readonly bool menu;
    readonly Random pace=new Random();
    Desktop desk;
    int choices,clicks;
    bool initial=true;
    public Player(Bridge b,bool inMenu) { bridge=b;menu=inMenu; }
    Picture Capture() { using(var bitmap=desk.Capture()) return new Picture(bitmap); }
    enum Stage { Main, Declare, Select }
    static Stage MenuStage(Frame f) { return f.type==7?Stage.Declare:Stage.Select; }
    bool Locate(Picture pic,Frame f,Stage stage,out Point target,out string note,out bool picker) {
      target=Point.Empty;picker=false;
      string board;
      bool valid=pic.Board(f,out board);note=board;
      if(stage==Stage.Select) {
        string detail;
        var ok=Menu.Choose(pic,f,out target,out detail,out picker);
        picker=picker&&valid;
        note+=" "+detail;
        return ok;
      }
      if(stage==Stage.Declare) {
        string detail;
        var ok=pic.Discard(f,true,out target,out detail);
        note+=" "+detail;
        return ok && pic.HasBoardAndTimer();
      }
      if(!valid) return false;
      string info;
      bool active=f.type==1 ? pic.Discard(f,false,out target,out info) : pic.Choice(f,out target,out info);
      note+=" "+info;
      return active;
    }
    public void Probe(Frame f) {
      Log.Say("读取模式 · "+f.state+" · 雀魂在前台 "+Desktop.IsGame());
      if(!Desktop.IsGame()) return;
      desk=new Desktop();
      Log.Say("客户区 "+desk.Bounds.Width+" × "+desk.Bounds.Height);
      if(f.state=="turn" || Log.Detail) Log.Say(desk.InputStatus());
      if(f.state!="turn") return;
      Log.Say(f.Move);
      var pic=Capture();
      Point pt;string note;bool picker;
      bool ok=Locate(pic,f,menu?MenuStage(f):Stage.Main,out pt,out note,out picker);
      Log.Say(note);
      Log.Say(pic.ButtonInfo());
      Log.Say(ok?"匹配 "+pt:"未匹配，不操作");
    }
    Frame Check(bool sent=false,bool waitChi=false) {
      desk.Verify();var frame=bridge.Read(false,sent,waitChi);desk.Verify();return frame;
    }
    public static bool ObserveOnly(Frame f,bool selecting,int confirmed) {
      return selecting && confirmed>=2 && f.type==2 && f.eventKind=="discard" &&
        f.choices.Length>=2 && f.legal.Contains(2) && !f.legal.Contains(9) &&
        (f.age>=3450 || f.remaining<=1500);
    }
    Frame WaitForChi(Frame f) {
      Log.Say("吃牌组合不明确，本巡不再点击，等待超时摸牌或他家优先动作");
      var timer=Stopwatch.StartNew();
      var next=Check(false,true);
      while(next.state=="pending" && timer.ElapsedMilliseconds<32000) {
        Safety.Pause(90);
        next=Check();
      }
      Safety.Need(next.state!="pending" && next.index>f.index && !string.IsNullOrEmpty(next.ack),
        "未能确认吃牌菜单关闭后的牌局变化");
      choices++;
      Log.Say("  "+next.ack+" · 累计 "+choices+" 个操作，"+clicks+" 次点击");
      return next;
    }
    static bool AnotherStep(Frame f) {
      return f.type==7 || (f.type>=2 && f.type<=6 && f.choices.Length>1);
    }
    static int Reserve(Frame f,bool firstStep) {
      return firstStep && AnotherStep(f)?1850:850;
    }
    public static bool EnoughTime(Frame f,bool firstStep) {
      return f.remaining>Reserve(f,firstStep);
    }
    // Draw a target once per decision, measured from the operation timestamp.
    // Never postpone passing, winning, an abort or the dealer's opening deal.
    public static int TargetAge(Frame f,bool ranked,Random random) {
      if(!ranked || f.eventKind=="start" || f.type<1 || f.type>7)return 0;
      // The final board check and OS scheduling run after the planned hover.
      // Leave room for them even when the random draw hits its upper bound.
      const int finalCheckMarginMs=300;
      int latest=(AnotherStep(f)?1600:2000)-finalCheckMarginMs;
      return random.Next(1000,latest+1);
    }
    public static int DelayBeforeFrame(Frame f,int target,bool secondFrame) {
      // The last-hand banner may still be fading after the clock appears.
      int animation=f.eventKind=="start"?5300:f.eventKind=="meld"?840:570;
      int wait=Math.Max(0,animation-f.age);
      if(target==0)return wait;
      // Allow for the two successive captures and the pre-click hover.
      // Optional waiting can never borrow from the long-time bank.
      int lead=secondFrame?Desktop.HoverMs:500;
      int budget=Math.Min(f.remaining,5000-f.age)-Reserve(f,true)-(secondFrame?350:675);
      return Math.Max(wait,Math.Min(target-lead-f.age,budget));
    }
    Frame Play(Frame f) {
      Log.Say(f.Move);
      Log.Trace("选项 "+string.Join(",",f.legal)+" 组合 "+f.choices.Length+" 事件 "+f.eventKind);
      var phase=menu&&initial ? MenuStage(f) : Stage.Main;
      if(menu&&initial) Safety.Need(AnotherStep(f),"当前操作不需要二次选牌");
      if(Program.Ranked) Safety.Need(EnoughTime(f,true),"本巡时间不足，请立即手动接管");
      int target=TargetAge(f,Program.Ranked,pace);
      if(target>0)Log.Trace("动作目标 "+target+" ms · 从本巡提示开始计时");
      initial=false;
      var time=Stopwatch.StartNew();
      desk.Park();
      Safety.Pause(135);
      string note="等待界面";
      Point? previous=null;int totalFrames=0,pickerFrames=0;
      int[] opening=null;
      while (time.ElapsedMilliseconds<11500) {
        var now=Check();
        if(!f.Same(now)) {Log.Say("操作前牌局已推进，本巡未追加点击");return now;}
        if(Program.Ranked && ObserveOnly(now,phase==Stage.Select,pickerFrames)) {
          Log.Say("选组复核 · "+note);
          return WaitForChi(f);
        }
        if(Program.Ranked) Safety.Need(EnoughTime(now,phase==Stage.Main),"本巡时间不足，请立即手动接管");
        int delay=DelayBeforeFrame(now,phase==Stage.Main?target:0,previous.HasValue);
        if(delay>0) {Safety.Pause(Math.Min(delay,130));continue;}
        var pic=Capture();
        Point p;bool picker;
        bool ok=Locate(pic,f,phase,out p,out note,out picker);
        if(picker)pickerFrames++;
        if(f.eventKind=="start" && phase==Stage.Main && ok) {
          var sample=pic.OpeningFaces(f);
          bool settled=opening!=null && sample.Zip(opening,(a,b)=>Math.Abs(a-b)).All(d=>d<=45);
          opening=sample;
          if(!settled)ok=false;
        }
        else opening=null;
        if(totalFrames++==0 || totalFrames%15==0 || (phase==Stage.Select && totalFrames<=5)) {
          Log.Trace(phase+" "+note);
          if(f.type!=1 && !note.Contains("B0[") && (totalFrames==1 || totalFrames%15==0)) Log.Trace(pic.ButtonInfo());
        }
        if (!ok || !previous.HasValue || previous.Value!=p) {
          previous=ok?(Point?)p:null;
          Safety.Pause(ok?134:195);
          continue;
        }
        // Only an unchanged log and two consecutive frames agreeing on the
        // same control can reach the single input boundary in Desktop.
        Log.Trace("准备操作 "+phase+" "+p);
        Frame advanced=null;
        bool clicked=desk.Click(p,delegate() {
          var current=Check();
          if(!f.Same(current)) { advanced=current;return false; }
          if(Program.Ranked) Safety.Need(EnoughTime(current,phase==Stage.Main),"点击前剩余时间不足，请立即手动接管");
          var last=Capture();
          Safety.Need(last.HasBoardAndTimer(),"点击前桌面或计时器已变化");
          return true;
        });
        if(!clicked) {
          Safety.Need(advanced!=null,"无法核实点击前的回合");
          Log.Say("操作前牌局已推进，本巡未追加点击");
          return advanced;
        }
        clicks++;
        if (phase==Stage.Main && AnotherStep(f)) {
          phase=MenuStage(f);
          previous=null;totalFrames=0;time.Restart();Safety.Pause(330);continue;
        }
        var timeout=Stopwatch.StartNew();
        bool sent=Program.Ranked;
        int limit=Program.Ranked && (f.eventKind=="discard" || f.eventKind=="kan") ? 32000 : 6600;
        while(timeout.ElapsedMilliseconds<limit) {
          Safety.Pause(90);
          var after=Check(sent);
          sent=false;
          if(after.state=="pending" || f.Same(after))continue;
          choices++;
          if(phase==Stage.Select && f.type==2 && f.choices.Length>1) {
            int from=note.IndexOf("组合区",StringComparison.Ordinal);
            Log.Say("吃牌选组 · "+after.ack+" · "+string.Join("|",f.own)+" · "+
              (from>=0?note.Substring(from):note));
          }
          Log.Say("  "+after.ack+" · 累计 "+choices+" 个操作，"+clicks+" 次点击");
          return after;
        }
        Log.Trace(Capture().ButtonInfo());
        throw new Halt("未收到操作回执，禁止重复点击");
      }
      Log.Trace(note);
      string label=phase==Stage.Declare?"立直选牌":phase==Stage.Select?"鸣牌组合":"待操作";
      throw new Halt("未能确认"+label+"画面，未点击。请检查自动理牌、计时器与牌桌布局");
    }
    public void Run() {
      Frame f=bridge.Read();
      Log.Say("按 F8 停止。接管后请保持雀魂在前台，不要移动鼠标。");
      if(f.state=="wait") Log.Say(Program.Ranked
        ?"等待新桌 · 请在雀魂选择「"+Program.Room+"」并完成匹配。限一桌，10 分钟内有效。"
        :"等待新桌 · 友人场 / 四人麻将 / 半庄 / 300 + 0 秒 / 三名电脑");
      int settling=-1;
      while (true) {
        Safety.Check();
        if (f.state=="done") {
          Log.Say((f.estimated?"按末局点数及未再发牌推断结束":Program.East?"东风战已结束":"本半庄已结束")+" · "+f.round+" 局 · "+f.roundLabel+
            " · 本家 "+(f.score.HasValue?f.score.ToString():"未记录")+" 点"+
            (f.rank.HasValue?" · 按点数第 "+f.rank+" 名":"")+" · "+choices+" 个操作 · "+clicks+" 次点击");
          Log.Say("已释放鼠标，不会返回大厅或自动开下一桌。");
          var result=bridge.Read(true);
          if(result.state=="review") {
            Log.Say((Program.Sanma&&Program.Rejoin?"续接后复算":"整场复算")+" · 一致 "+result.matched+" / "+result.total+" · 无法确认 "+result.unclear);
            Log.Say("图表复盘  运行记录\\"+result.html);
            Log.Say("表格明细  运行记录\\"+result.file);
          }
          else Log.Say("本场记录不足，未生成复盘。");
          return;
        }
        if (f.state=="wait") {Safety.Pause(280);f=bridge.Read();continue;}
        if (desk==null) {
          // Allows a double-clicked recovery launcher to give the game its focus back.
          var focus=Stopwatch.StartNew();
          while(!Desktop.IsGame() && focus.ElapsedMilliseconds<15000) {
            Safety.Pause(180);f=bridge.Read();
          }
          desk=new Desktop();
          Log.Say((Program.Ranked?Program.Room+"已核实":"四人半庄和三名电脑已核实")+" · 窗口 "+desk.Bounds.Width+" × "+desk.Bounds.Height);
          if(f.state=="done") continue;
        }
        if (f.state=="turn") {f=Play(f);continue;}
        Safety.Need(f.state=="settling"||f.state=="idle","无法确认当前状态");
        if(f.state=="settling"&&settling!=f.index) {
          settling=f.index;
          Log.Say(f.round==0?"正在开局":f.roundLabel+" 结算 · 本家 "+
            (f.score.HasValue?f.score.ToString():"未记录")+" 点，等待下一局或终局确认");
        }
        Safety.Pause(125);f=Check();
      }
    }
  }

  static class Program {
#if REJOIN_SILVER
    public static readonly bool Rejoin=true;
#else
    public static readonly bool Rejoin=false;
#endif
#if SILVER_EAST
    public static readonly bool East=true;
#else
    public static readonly bool East=false;
#endif
#if SILVER_SANMA
    public static readonly bool Sanma=true;
#else
    public static readonly bool Sanma=false;
#endif
    public static readonly string Room=Sanma?"银之间三人南":East?"银之间四人东":"段位四人南";
#if RANKED
    public static readonly bool Ranked=true;
#else
    public static readonly bool Ranked=false;
#endif
    static int Main(string[] args) {
      Console.OutputEncoding=new UTF8Encoding(false);
      int code=0;bool manual=args.Length==0 && !East;
      try {
        if(args.Contains("--self-test")) return Tests.Run();
#if AUTO_CLOSE
        manual=false;
#endif
        if(Ranked && args.Length==1 && args[0]=="--check-model") {
          using(var verifier=new Bridge(false,true)) {
            Safety.Need(verifier.Read().state=="ready","策略自检未完成");
          }
          return 0;
        }
        string[] allowed={"--play","--resume","--resume-menu","--debug","--probe","--status"};
        Safety.Need(args.All(allowed.Contains),"不支持的参数");
        bool probe=args.Contains("--probe")||args.Contains("--status");
        bool menu=args.Contains("--resume-menu"),resume=menu||args.Contains("--resume")||args.Contains("--probe");
        Safety.Need(!Ranked || !resume,"段位版请用独立的银之间续接程序。只读检查请用 --status");
        Desktop.Prepare();
        bool created;
        using(var mutex=new Mutex(true,@"Local\RiichiLocalPracticeOneTable",out created)) {
          Safety.Need(created||probe,"本机已有一个麻将助手在运行");
          Log.Detail=args.Contains("--debug");
          if(!probe)Log.Open();
          if(Ranked) {
            Log.Say(Room+"助手 · 只接一桌 · 不会自动匹配");
            Log.Say("常规出牌目标为提示后 1～2 秒。二次选牌共用一次等待，时间不足时缩短等待。");
            Log.Say("自动操作会影响其他玩家和实际段位，使用第三方软件可能导致账号受罚。");
          }
          else Log.Say("四麻人机助手 · 仅限三名电脑对手 · 每次只打一个半庄");
#if REJOIN_SILVER
          if(!probe) {
            Log.Say("仅续接指定银之间"+(Sanma?"三人南":"四人南")+"，等待雀魂前台。交接前已出现的操作不会重复点击。");
            var waitFocus=Stopwatch.StartNew();
            while(!Desktop.IsGame() && waitFocus.ElapsedMilliseconds<60000)Safety.Pause(100);
            Safety.Need(Desktop.IsGame(),"未能确认雀魂前台");
          }
#endif
          using(var bridge=new Bridge(resume)) {
            var player=new Player(bridge,menu);
            if(probe)player.Probe(bridge.Read());else player.Run();
          }
          if(created)mutex.ReleaseMutex();
        }
      }
      catch(Halt h) {Log.Say("已停止 · "+h.Message);code=2;}
      catch(Exception e) {Log.Say("异常退出 · "+e.GetType().Name+"，未继续操作");code=3;}
      finally {Log.Close();}
      if(manual) {
        Console.WriteLine("按回车关闭此窗口。");
        Console.ReadLine();
      }
      return code;
    }
  }
}
