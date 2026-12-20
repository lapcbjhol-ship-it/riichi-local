// Compiled only by verify-desktop.cjs, in place of Desktop.cs. There is no
// native input, no actual screenshot and no contact with the game.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

namespace Practice {
  sealed class Cue {
    public string[] tiles {get;set;}
    public bool separate {get;set;}
    public bool declare {get;set;}
    public bool race {get;set;}
    public int[] buttons {get;set;}
    public string[][] pairs {get;set;}
    public Cue pickerBeforeDraw {get;set;}
    public double x {get;set;}
    public double y {get;set;}
  }
  sealed class Desktop {
    static Cue[] cues;
    static int index;
    public Rectangle Bounds {get {return new Rectangle(0,0,1280,720);}}
    public static void Prepare(){}
    public static bool IsGame(){return true;}
    public static bool IsLayout(Size s){return s.Width==1280;}
    public string InputStatus(){return "simulation";}
    public void Verify(){Safety.Check();}
    public void Park(){
      Verify();
      // Only a new decision can dismiss the intentionally ambiguous picker.
      if(index<cues.Length)cues[index].pickerBeforeDraw=null;
    }
    static void Mark(Graphics g,int x,int y,int w,int h,string t) {
      // Abstract shapes, deliberately different for the three chi groups.
      int k=t[0]-'0';
      if(t[1]=='s' && (k==0||k==5||k==6||k==8)) {
        Tests.MarkBamboo(g,x,y,w,h,k);
        return;
      }
      g.FillRectangle(Brushes.White,x-w/2,y-h/2,w,h);
      if(k==2)g.FillRectangle(Brushes.Black,x-w/3,y-h/4,w/4,h/2);
      if(k==3)g.FillRectangle(Brushes.Black,x+w/10,y-h/4,w/4,h/2);
      if(k==0)g.FillRectangle(Brushes.Red,x-w/3,y-h/3,2*w/3,h/4);
      if(k==6)g.FillRectangle(Brushes.Black,x-w/3,y+h/10,2*w/3,h/4);
    }
    public Bitmap Capture() {
      Cue c=cues[index].pickerBeforeDraw??cues[index];
      // Emulate the cost of capturing and checking a large game window.
      // Exercise both fast and slow captures without reading the real desktop.
      if(!c.race && index%3!=0)Safety.Pause(index%3==1?60:100);
      var img=new Bitmap(1280,720);
      Func<double,int> X=u=>(int)Math.Round(640+720*u);
      Func<double,int> Y=v=>(int)Math.Round(720*v);
      using(var g=Graphics.FromImage(img)){
        g.Clear(Color.FromArgb(35,58,72));
        g.FillRectangle(Brushes.LimeGreen,10,352,36,31);
        g.FillRectangle(Brushes.Orange,38,137,108,18);
        g.FillRectangle(Brushes.White,32,47,40,39);
        g.FillRectangle(Brushes.Cyan,600,266,65,15);
        g.FillRectangle(Brushes.White,1000,526,65,34);
        for(int i=0;i<c.tiles.Length;i++) {
          double x=-.64+.08765*i+(i==c.tiles.Length-1&&c.separate?.0276:0);
          if(!c.declare||Math.Abs(x-c.x)<.01)Mark(g,X(x),Y(.918),63,89,c.tiles[i]);
        }
        if(c.buttons!=null)for(int i=0;i<c.buttons.Length;i++) {
          int t=c.buttons[i],x=X(.316-.268*i),y=Y(.758);
          Brush b=t==0?Brushes.Black:t==2?Brushes.LimeGreen:t==3||t==11?Brushes.RoyalBlue:
            t<=6?Brushes.MediumOrchid:Brushes.Red;
          g.FillRectangle(b,x-72,y-28,144,56);
          if(t==2)g.FillRectangle(Brushes.Cyan,x-56,y-18,16,36);
          g.FillRectangle(Brushes.White,x-10,y-19,20,38);
          if(t>=7 && t!=11)g.FillRectangle(Brushes.Gold,x-58,y-18,36,36);
        }
        if(c.pairs!=null)for(int i=0;i<c.pairs.Length;i++) {
          int x=X(c.pairs.Length==2?-.111+i*.185:-.34+i*.25),y=Y(c.pairs.Length==2?.713:.71);
          Mark(g,x-26,y,52,75,c.pairs[i][0]);
          Mark(g,x+26,y,52,75,c.pairs[i][1]);
        }
      }
      return img;
    }
    static void Signal() {
      Console.WriteLine("SIM "+index);
      Safety.Need(Console.ReadLine()=="ok","模拟牌谱未响应");
    }
    public const int HoverMs=85;
    public bool Click(Point p,Func<bool> confirm) {
      Cue c=cues[index];
      Safety.Need(c.pickerBeforeDraw==null,"未确认的二次选择不应再点击");
      Safety.Need(Math.Abs(p.X-640-720*c.x)<=5 && Math.Abs(p.Y-720*c.y)<=5,
        "模拟目标不符 "+index+" · "+p);
      Safety.Pause(HoverMs);
      if(c.race)Signal();
      bool ok=confirm();
      Safety.Need(ok!=c.race,"模拟抢先操作处理不符");
      if(ok) {Signal();Safety.Pause(133);}
      index++;return ok;
    }
    public static int Main() {
      Console.OutputEncoding=new UTF8Encoding(false);
      try {
        Safety.Stop=false;
        var local=AppDomain.CurrentDomain.BaseDirectory;
        Safety.Need(Path.GetFullPath(Environment.GetEnvironmentVariable("MAHJONG_HELPER_HOME")).TrimEnd('\\')==
          local.TrimEnd('\\'),"模拟目录必须隔离");
        cues=new JavaScriptSerializer().Deserialize<Cue[]>(File.ReadAllText(Path.Combine(local,"cues.json")));
        Log.Detail=true;
        using(var bridge=new Bridge(false)){new Player(bridge,false).Run();}
        Safety.Need(index==cues.Length,"存在未执行的模拟操作");
        return 0;
      } catch(Exception e) {Console.Error.WriteLine(e);return 1;}
    }
  }
}
