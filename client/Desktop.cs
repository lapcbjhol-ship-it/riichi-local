using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// The only native input in this application. All positions are measured in
// the currently visible Unity client area. There is no background input.
namespace Practice {
  sealed class Desktop {
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int X, Y, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MouseInput {
      public int dx, dy; public uint data, flags, time; public UIntPtr extra;
    }
    [StructLayout(LayoutKind.Sequential)] struct Input { public uint type; public MouseInput mouse; }
    [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint size, time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput info);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr flag);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref Point pt);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int len);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder text, int len);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point pt);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, int flags);
    [DllImport("user32.dll")] static extern uint SendInput(uint n, Input[] input, int size);
    IntPtr window; int process;
    public Rectangle Bounds {get; private set;}
    Point? parked;

    public static void Prepare() {
      try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); }
      catch(EntryPointNotFoundException) { SetProcessDPIAware(); }
      Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs args) {
        args.Cancel=true; Safety.Stop=true;
      };
      var thread=new Thread(delegate() {
        while(!Safety.Stop) {
          if (GetAsyncKeyState(0x77)<0) Safety.Stop=true;
          Thread.Sleep(15);
        }
      });
      thread.IsBackground=true;
      thread.Start();
    }
    public static bool IsLayout(Size s) {
      double aspect = s.Width/(double)Math.Max(1,s.Height);
      return s.Height>=600 && s.Height<=2160 && aspect>=1.73 && aspect<=1.98;
    }
    static Rectangle Area(IntPtr w) {
      var origin=new Point(); Rect rect;
      Safety.Need(GetClientRect(w,out rect)&&ClientToScreen(w,ref origin),"无法测量游戏窗口");
      var area=new Rectangle(origin.X,origin.Y,rect.Right,rect.Bottom);
      Safety.Need(IsLayout(area.Size),"窗口比例或大小不匹配，请使用 16:9 到 1.98:1 的横屏窗口");
      return area;
    }
    public static bool IsGame() {
      var w=GetForegroundWindow();
      if (w==IntPtr.Zero || IsIconic(w) || !IsWindowVisible(w)) return false;
      var title=new StringBuilder(256);var cls=new StringBuilder(128);int pid;
      GetWindowText(w,title,title.Capacity);
      GetClassName(w,cls,cls.Capacity);
      GetWindowThreadProcessId(w,out pid);
      if (title.ToString()!="雀魂麻將" || cls.ToString()!="UnityWndClass" || pid<=0) return false;
      try { using(var proc=Process.GetProcessById(pid)) return proc.ProcessName.Equals("Jantama_MahjongSoul",StringComparison.OrdinalIgnoreCase); }
      catch(ArgumentException) {return false;}
    }
    public Desktop() {
      window=GetForegroundWindow();
      Safety.Need(IsGame() && GetForegroundWindow()==window,"雀魂客户端不在前台，未接管");
      GetWindowThreadProcessId(window,out process);
      Bounds=Area(window);
      Verify();
    }
    bool Owns(Point pt) { return Bounds.Contains(pt) && GetAncestor(WindowFromPoint(pt),2)==window; }
    static bool Near(Point a, Point b) {return Math.Abs(a.X-b.X)<=3 && Math.Abs(a.Y-b.Y)<=3;}
    public void Verify() {
      Safety.Check();
      int pid;
      GetWindowThreadProcessId(window,out pid);
      Safety.Need(pid==process && GetForegroundWindow()==window && !IsIconic(window) && IsWindowVisible(window),
        "前台窗口变化，已停止");
      Safety.Need(Bounds==Area(window),"游戏窗口位置或尺寸变化，已停止");
      Point p;
      if (parked.HasValue) Safety.Need(GetCursorPos(out p)&&Near(p,parked.Value),"检测到鼠标接管，已停止");
      Safety.Need(GetAsyncKeyState(1)>=0&&GetAsyncKeyState(2)>=0&&GetAsyncKeyState(4)>=0,"检测到鼠标按键，已停止");
      Safety.Need(GetAsyncKeyState(0x77)>=0,"F8 已停止");
    }
    public Bitmap Capture() {
      Verify();
      Safety.Need(IsGame(),"目标不再是雀魂客户端");
      foreach (double xp in new double[]{.025,.25,.50,.75,.975})
        foreach (double yp in new double[]{.05,.38,.74,.92})
          Safety.Need(Owns(new Point(Bounds.X+(int)(xp*Bounds.Width),Bounds.Y+(int)(yp*Bounds.Height))),"游戏窗口被遮挡或超出屏幕");
      var image=new Bitmap(Bounds.Width, Bounds.Height, PixelFormat.Format32bppRgb);
      try {
        using (var g=Graphics.FromImage(image))
          g.CopyFromScreen(Bounds.Location,Point.Empty,Bounds.Size,CopyPixelOperation.SourceCopy);
        Verify();
        return image;
      }
      catch {image.Dispose();throw;}
    }
    static bool Send(uint flags) {
      var it=new Input();
      it.mouse.flags=flags;
      return SendInput(1,new Input[]{it},Marshal.SizeOf(typeof(Input)))==1;
    }
    Point Target(Point relative) {
      var p=new Point(relative.X+Bounds.X,relative.Y+Bounds.Y);
      Safety.Need(Owns(p),"目标被遮挡，已停止");
      return p;
    }
    void Move(Point p) {
      Verify();
      Safety.Need(Owns(p)&&SetCursorPos(p.X,p.Y),"无法安全移动鼠标");
      parked=p;
    }
    Point RestPoint { get { return new Point(Bounds.Width/2,(int)(Bounds.Height*.55)); } }
    // Read-only probe for investigating a stop. No key contents, clicks or
    // absolute cursor coordinates are collected, and no guard is overridden.
    public string InputStatus() {
      Point cursor;
      var info=new LastInput{size=(uint)Marshal.SizeOf(typeof(LastInput))};
      if(!IsGame() || !GetCursorPos(out cursor) || !GetLastInputInfo(ref info))
        return "无法确认输入状态";
      uint seconds=unchecked((uint)Environment.TickCount-info.time)/1000;
      var center=Target(RestPoint);
      var distance=Math.Max(Math.Abs(cursor.X-center.X),Math.Abs(cursor.Y-center.Y));
      string location=distance<=3?"停驻点":distance<=24?"小幅偏移":"已离开停驻点";
      return "鼠标"+location+" · 距上次输入 "+(seconds>600?"超过 600":seconds.ToString())+" 秒";
    }
    public void Park() { Move(Target(RestPoint)); }
    public const int HoverMs=85;
    public bool Click(Point relative,Func<bool> confirm) {
      Verify();
      Safety.Need(relative.Y>=.47*Bounds.Height && relative.Y<.98*Bounds.Height &&
        Math.Abs(relative.X-Bounds.Width*.5)<.75*Bounds.Height,"点击目标超出牌桌操作区");
      var p=Target(relative);
      Move(p);
      Safety.Pause(HoverMs);
      // A simultaneous claim can resolve while the pointer is hovering.
      // Cancel the click unless the caller still sees the same decision.
      if (!confirm()) { Park();return false; }
      Verify();
      Safety.Need(Owns(p)&&IsGame()&&GetForegroundWindow()==window,"目标已切换");
      Safety.Check();
      var pressedAt=DateTime.Now;
      Safety.Need(Send(2),"系统未接受鼠标按下");
      bool up=false;
      try { Thread.Sleep(78); }
      finally { up=Send(4); if (!up) up=Send(4); }
      Safety.Need(up,"系统未接受鼠标释放");
      Safety.Pause(55);
      Park();
      // Record the press after release so logging cannot extend a click.
      if(Program.Ranked && Log.Detail)Log.Trace("按下时刻 "+pressedAt.ToString("HH:mm:ss.fff"));
      return true;
    }
  }
}
