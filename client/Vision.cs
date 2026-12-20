using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Runtime.InteropServices;

namespace Practice {
  // Unity places most board elements relative to the centre and the height
  // of the window. Only the auto-sort toggle is anchored to the left edge.
  sealed class Picture {
    public readonly int W,H;
    readonly byte[] pixels;
    readonly int stride;
    public Picture(Bitmap bitmap) {
      W=bitmap.Width; H=bitmap.Height;
      var b=bitmap.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format32bppRgb);
      try {
        stride=b.Stride;
        pixels=new byte[stride*H];
        Marshal.Copy(b.Scan0,pixels,0,pixels.Length);
      }
      finally {bitmap.UnlockBits(b);}
    }
    public int X(double u) {return (int)Math.Round(W/2.0+u*H);}
    public int Y(double v) {return (int)Math.Round(v*H);}
    public Point At(double u,double v) {return new Point(X(u),Y(v));}
    public static double TileX(int i,int n,bool separate) {
      return -.640+.08765*i+((separate && i==n-1)?.0276:0);
    }
    public const double FaceY=.918;
    public const double ButtonY=.758;
    public static double ButtonX(int i) {return .316-.268*i;}
    public struct Stats {
      public int N, White, Pale, Dark, Bright, Gold, Green, Cyan, Blue, Red, Violet;
      public int P(int total) {return N==0?0:(1000*total/N);}
      public int Colour {get{return P(Math.Max(Math.Max(Gold,Green),Math.Max(Math.Max(Red,Blue),Violet)));}}
      public override string ToString() {
        return string.Format("白{0} 亮{1} 暗{2} 黄{3} 绿{4} 青{5} 蓝{6} 红{7} 紫{8}",
          P(White),P(Bright),P(Dark),P(Gold),P(Green),P(Cyan),P(Blue),P(Red),P(Violet));
      }
    }
    // Values are proportions per thousand. Only these totals, never images,
    // appear in diagnostics. A frame lives just long enough for one decision.
    public Stats Sample(double u,double v,double w,double h) {
      int x0=Math.Max(0,X(u-w/2)), x1=Math.Min(W,X(u+w/2));
      int y0=Math.Max(0,Y(v-h/2)), y1=Math.Min(H,Y(v+h/2));
      int step=Math.Max(1,H/520);
      var s=new Stats();
      for(int y=y0;y<y1;y+=step) for(int x=x0;x<x1;x+=step) {
        int p=y*stride+x*4,b=pixels[p],g=pixels[p+1],r=pixels[p+2];
        s.N++;
        int lo=Math.Min(r,Math.Min(g,b)),hi=Math.Max(r,Math.Max(g,b));
        if (lo>=171 && hi-lo<=53) s.White++;
        if (lo>=106 && hi-lo<=49) s.Pale++;
        if (lo>=211 && hi-lo<=38) s.Bright++;
        if (hi<=95) s.Dark++;
        if (r>161 && g>86 && r>b+68 && g>b+23 && r+14>=g) s.Gold++;
        if (g>=112 && g>r+29 && g>b+20) s.Green++;
        if (g>=145 && b>=139 && Math.Min(g,b)>r+34) s.Cyan++;
        if (b>=145 && b>=g+17 && b>r+40) s.Blue++;
        if (r>=138 && r>g+46 && r>b+26) s.Red++;
        if (b>=126 && r>101 && b>g+30 && r>g+20) s.Violet++;
      }
      return s;
    }
    public bool WhiteAt(int x,int y) {
      if(x<0||x>=W||y<0||y>=H) return false;
      int p=y*stride+x*4,b=pixels[p],g=pixels[p+1],r=pixels[p+2];
      return Math.Min(r,Math.Min(g,b))>=166 && Math.Max(r,Math.Max(g,b))-Math.Min(r,Math.Min(g,b))<50;
    }
    public bool RedAt(int x,int y) {
      if(x<0||x>=W||y<0||y>=H)return false;
      int p=y*stride+x*4,b=pixels[p],g=pixels[p+1],r=pixels[p+2];
      return r>108 && r>g+45 && r>b+27;
    }
    public Stats Face(int i,Frame f) {
      return Sample(TileX(i,f.hand.Length,f.separate),FaceY,.070,.104);
    }
    public int[] OpeningFaces(Frame f) {
      return Enumerable.Range(0,f.hand.Length).Select(i=>{
        var s=Face(i,f);
        return s.P(s.White);
      }).ToArray();
    }
    public bool HasBoardAndTimer() {
      var center=Sample(0,.390,.18,.105);
      var clock=Sample(.546,.748,.245,.145);
      var sort=Sample(-W/(2.0*H)+.042,.505,.073,.073);
      return sort.P(sort.Green)>=28 && center.P(center.Cyan)>=5 && clock.P(clock.Bright)>=23;
    }
    public static bool Restricted(Frame f, string tile) {
      if (f.eventKind!="meld" || f.type!=1 || f.choices==null) return false;
      return f.choices.SelectMany(group=>group).Any(t=>t.Replace('0','5')==tile.Replace('0','5'));
    }
    public static bool RowMatches(Frame f,IList<int> faces) {
      if (faces.Count!=f.hand.Length || faces.Count==0) return false;
      if (f.eventKind=="start") return faces.All(v=>v>=285);
      // Kuikae is a restriction on a tile value, not a number of positions.
      // Several copies of a prohibited value can all be dimmed at once.
      if (f.eventKind=="meld" && f.type==1) {
        int available=0;
        for(int i=0;i<faces.Count;i++) {
          if(Restricted(f,f.hand[i])) continue;
          if(faces[i]<285)return false;
          available++;
        }
        return available>0 && !Restricted(f,f.tile);
      }
      return faces.Count(v=>v>=300)>=Math.Max(1,faces.Count-2);
    }
    public bool Board(Frame f,out string note) {
      var center=Sample(0,.390,.18,.105);
      var clock=Sample(.546,.748,.245,.145);
      var label=Sample(-W/(2.0*H)+.153,.195,.288,.055);
      var sort=Sample(-W/(2.0*H)+.042,.505,.073,.073);
      var top=Sample(-W/(2.0*H)+.111,.085,.205,.105);
      int n=f.hand.Length;var faces=new List<int>();
      for(int i=0;i<n;i++) {var s=Face(i,f);faces.Add(s.P(s.White));}
      int green=sort.P(sort.Green),cyan=center.P(center.Cyan),timer=clock.P(clock.Bright);
      int orange=label.P(label.Gold),dora=top.P(top.White);
      note=string.Format("理{0} 中{1} 时{2} 桌{3} 宝{4} 牌[{5}]",
          green,cyan,timer,orange,dora,string.Join(",",faces));
      bool main=green>=28 && cyan>=5 && timer>=23 && orange>=12 && dora>=38;
      return main && RowMatches(f,faces);
    }
    public Stats Button(int index) {
      return Sample(ButtonX(index),ButtonY,.207,.077);
    }
    public string ButtonInfo() {
      return string.Join(" ",Enumerable.Range(0,4).Select(i=>"B"+i+"["+Button(i)+"]"));
    }
    public bool Choice(Frame f,out Point p,out string note) {
      p=Point.Empty;
      var slots=Enumerable.Range(0,4).Select(Button).ToArray();
      var skip=slots[0];
      note=ButtonInfo();
      bool pass=skip.P(skip.White)>=35 && skip.P(skip.Dark)>=185 && skip.Colour<70;
      if(f.type==0) {
        if (!pass || slots[1].Colour<42) return false;
        p=At(ButtonX(0),ButtonY);return true;
      }
      var opts=f.legal.Where(t=>t!=1).Distinct().ToArray();
      if(f.type==11) {
        if(!pass || !opts.Contains(11) || opts.Length>3 ||
           opts.Any(t=>t!=11 && t!=7 && t!=4 && t!=6))return false;
        int north=0,riichi=0,kan=0;
        for(int i=1;i<=opts.Length;i++) {
          var s=slots[i];
          if(s.Colour<52 || (s.P(s.White)<8 && s.Colour<140))return false;
          if(opts.Contains(7) && s.P(s.Red)>=165 && s.P(s.Gold)>=75 && s.P(s.Violet)<=100)riichi++;
          else if((opts.Contains(4)||opts.Contains(6)) && s.P(s.Violet)>=52)kan++;
          else if(north==0)north=i;
          else return false;
        }
        if(north==0 || riichi!=(opts.Contains(7)?1:0) || kan!=opts.Count(t=>t==4||t==6))return false;
        p=At(ButtonX(north),ButtonY);return true;
      }
      // Buttons for an optional call are left of the dark "pass" button.
      // The hand may also be discarded directly while riichi is offered.
      var candidates=new List<int>();
      for (int i=1;i<=Math.Min(3,opts.Length);i++) {
        var s=slots[i];
        if(!pass) continue;
        int colour=s.Colour;
        if(f.type==2) colour=s.P(s.Green);
        if(f.type==3) {
          // A green chi button also has cyan highlights. Require blue fill.
          if(s.P(s.Blue)<42 || s.P(s.Blue)<=s.P(s.Green))continue;
          colour=s.P(s.Blue+s.Cyan);
        }
        if(f.type==4 || f.type==5 || f.type==6) colour=s.P(s.Violet);
        if(f.type==7 || f.type==8 || f.type==9) {
          if (s.P(s.Red)<165 || s.P(s.Gold)<75 || s.P(s.Violet)>100) continue;
        }
        else if (colour<52 || (s.P(s.White)<8 && colour<140)) continue;
        candidates.Add(i);
      }
      if (candidates.Count!=1) return false;
      p=At(ButtonX(candidates[0]),ButtonY);return true;
    }
    public bool Discard(Frame f, bool declaring, out Point p, out string note) {
      int i=f.position-1,n=f.hand.Length;
      p=Point.Empty;note="舍牌位置无效";
      if(i<0 || i>=n || f.hand[i]!=f.tile || n%3!=2 || Restricted(f,f.tile)) return false;
      var s=Face(i,f);
      note="舍牌亮度 "+s.P(s.White);
      if(s.P(s.White)<330) return false;
      if(declaring) {
        var dark=Enumerable.Range(0,n).Count(j=>{var a=Face(j,f);return a.P(a.White)<220;});
        if (dark==0 && f.choices.SelectMany(t=>t).Distinct().Count()<f.hand.Distinct().Count()) {
          note="立直选牌画面未出现";return false;
        }
      }
      p=At(TileX(i,n,f.separate),FaceY);
      return true;
    }
  }
}
