using System;
using System.Drawing;
using System.Linq;
using System.Collections.Generic;

namespace Practice {
  // The combination picker is allowed to choose a group only when both
  // its count and its glyphs agree with the action supplied by the engine.
  static class Menu {
    struct Band {
      public int L,R;
      public int W {get {return R-L;}}
      public int Center {get {return (L+R)/2;}}
    }
    static List<Band> Bands(int lo,int hi,int gap,int min,Func<int,bool> lit) {
      var found=new List<Band>();int l=-1,last=-1;
      for(int x=lo;x<=hi;x++) {
        if(x<hi&&lit(x)) {if(l<0)l=x;last=x;}
        if((x==hi||x-last>gap)&&l>=0) {
          if(last+1-l>=min)found.Add(new Band {L=l,R=last+1});
          l=-1;
        }
      }
      return found;
    }
    // A coarse ink mask is independent of scale. Keep red ink distinct when
    // the picker offers both a normal and red five with the same glyph.
    static byte[] Glyph(Picture pic,int x,int y,int w,int h,bool distinguishRed) {
      var a=new byte[18*26];
      for(int i=0;i<a.Length;i++) {
        int col=i%18,row=i/18;
        int px=x+(int)((col-8.5)*w/20),py=y+(int)((row-12.5)*h/29);
        a[i]=(byte)(pic.WhiteAt(px,py)?0:(distinguishRed&&pic.RedAt(px,py)?2:1));
      }
      return a;
    }
    static double Diff(byte[] x,byte[] y) {
      double best=1;
      for(int dx=-1;dx<=1;dx++) for(int dy=-2;dy<=2;dy++) {
        int diff=0,total=0;
        for(int j=2;j<24;j++)for(int i=1;i<17;i++) {
          int k=j*18+i;
          if(x[k]!=y[k+18*dy+dx])diff++;
          total++;
        }
        best=Math.Min(best,(double)diff/total);
      }
      return best;
    }
    // A different one-to-one assignment must change at least two groups.
    // The two smallest local margins bound the mean cost increase of any
    // such change. The group we will click must also be clear on its own.
    public static int Match(string[] names,double[] best,double[] gaps,string wanted) {
      int n=names.Length;
      if(n<2||n>6||best.Length!=n||gaps.Length!=n||names.Distinct().Count()!=n)return -1;
      int index=Array.IndexOf(names,wanted);
      if(index<0||!(gaps[index]>.023)||!best.All(v=>v>=0 && v<.230))return -1;
      if(!gaps.All(v=>v>0 && v<=1))return -1;
      return gaps.OrderBy(v=>v).Take(2).Average()>.023 ? index : -1;
    }
    // Two choices that differ only in a red five have a second, independent
    // signal. Use it only if both glyph assignments agree with the ink and
    // the colour difference is also visible on the player's own tiles.
    public static int MatchFives(string[] names,double[] best,double[] gaps,string wanted,
      int[] redInk,int handContrast) {
      if(names.Length!=2 || best.Length!=2 || gaps.Length!=2 || redInk.Length!=2 || handContrast<12)return -1;
      int red=Array.FindIndex(names,n=>n.Contains("0"));
      if(red<0 || names[1-red].Contains("0") || names[red].Count(c=>c=='0')!=1)return -1;
      var normalised=names[red].Replace('0','5').Split('|').OrderBy(t=>t);
      if(!normalised.SequenceEqual(names[1-red].Split('|').OrderBy(t=>t)))return -1;
      if(!best.All(v=>v>=0 && v<.300) || !gaps.All(v=>v>.060 && v<=1))return -1;
      if(redInk[red]-redInk[1-red]<Math.Max(12,handContrast/2))return -1;
      return Array.IndexOf(names,wanted);
    }
    // Two chi runs may share a tile (e.g. 56 and 68 on a 7). Compare
    // that repeated symbol inside the menu at its own scale. The other
    // symbols still need to favour different legal pairs from the hand.
    public static int MatchShared(string[] names,double[] best,double[] gaps,string wanted,
        double repeated,double runnerUp) {
      if(names.Length!=2 || names[0]==names[1] || best.Length!=2 || gaps.Length!=2)return -1;
      var a=names[0].Split('|');var b=names[1].Split('|');
      if(a.Length!=2 || b.Length!=2 || a.Intersect(b).Count()!=1)return -1;
      var tiles=a.Union(b).ToArray();
      if(tiles.Length!=3 || tiles.Any(t=>t.Length!=2 || t[0]<'1' || t[0]>'9' || t[1]!=tiles[0][1]))return -1;
      if(!(repeated>=0 && repeated<.095 && runnerUp-repeated>.045 && runnerUp<=1))return -1;
      int hit=Array.IndexOf(names,wanted);
      if(hit<0 || !best.All(v=>v>=0 && v<.285) || !gaps.All(v=>v>.012 && v<=1))return -1;
      return gaps[hit]>.030 && gaps.Average()>.028 ? hit : -1;
    }
    // On pinzu the circles in the hand and the picker can differ in scale.
    // Permit a weak non-target only if the target is decisive, both pairs
    // support the same assignment, and the shared symbol is uniquely closer
    // than any other pairing. No assumption about the left-to-right order.
    public static int MatchCircles(string[] names,double[] best,double[] gaps,string wanted,
        double common,double other) {
      if(names.Length!=2 || best.Length!=2 || gaps.Length!=2 || names[0]==names[1])return -1;
      int hit=Array.IndexOf(names,wanted);
      if(hit<0 || !best.All(x=>x>=0 && x<.270) || !gaps.All(x=>x>.0025 && x<=1))return -1;
      if(!(gaps[hit]>.070 && gaps.Average()>.040 && common>=0 && common<.205 &&
         other<=1 && other-common>.105 && common<other*.64))return -1;
      return AlternateRuns(names,'p') ? hit : -1;
    }
    // In two manzu runs the common lower character can make every tile
    // look similar. Only resolve a near miss if BOTH hand comparisons
    // agree and one cross-menu match is less than half the next distance.
    public static int MatchCharacters(string[] names,double[] best,double[] gaps,string wanted,
        double common,double other) {
      if(!AlternateRuns(names,'m') || best.Length!=2 || gaps.Length!=2)return -1;
      if(!(common>=0 && common<.050 && other<=1 && other-common>.045 && 2*common<other))return -1;
      if(!best.All(x=>x>=0 && x<.155) || !gaps.All(x=>x>.021 && x<=1) ||
          !(gaps.Average()>.027))return -1;
      return Array.IndexOf(names,wanted);
    }
    static bool AlternateRuns(string[] names,char suit) {
      if(names.Length!=2)return false;
      var a=names[0].Split('|');var b=names[1].Split('|');
      var tiles=a.Union(b).ToArray();
      if(a.Length!=2 || b.Length!=2 || tiles.Length!=3 || a.Intersect(b).Count()!=1 ||
          tiles.Any(t=>t.Length!=2 || t[1]!=suit || t[0]<'1' || t[0]>'9'))return false;
      // The two sets must really be alternate runs on the same discard.
      var ranks=tiles.Select(t=>t[0]-'0').OrderBy(x=>x).ToArray();
      if(ranks[2]-ranks[0]!=3)return false;
      int offered=Enumerable.Range(ranks[0],4).Except(ranks).Single();
      foreach(var pair in new[]{a,b}) {
        int[] run={pair[0][0]-'0',pair[1][0]-'0',offered};
        if(run.Max()-run.Min()!=2)return false;
      }
      return true;
    }
    // 67s and 79s can have nearly identical silhouettes. Once the two
    // sevens match, check the colour on the OTHER two tiles against the
    // actual hand. Never assume an order or a particular tile design.
    public static int MatchBamboo(string[] names,double[] best,double[] gaps,string wanted,
        double common,double other,int[] handRed,int[] menuRed,int[] sharedInk=null) {
      if(!AlternateRuns(names,'s') || best.Length!=2 || gaps.Length!=2 ||
          handRed.Length!=2 || menuRed.Length!=2)return -1;
      if(!(common>=0 && other<=1) || !best.All(x=>x>=0) || !gaps.All(x=>x<=1))return -1;
      bool close=common<.070 && other-common>.050 && best.All(x=>x<.220) &&
          gaps.All(x=>x>.003) && gaps.Max()>.010;
      // Small red marks on e.g. a seven can lose a couple of sample
      // points at menu scale. Accept a smaller patch only when BOTH
      // pairs win clearly and the shared tile is well isolated.
      bool clear=common<.120 && other-common>.150 && common<.45*other &&
          best.All(x=>x<.270) && gaps.All(x=>x>.050);
      // With e.g. 56s / 68s the six can look different on either
      // side of a group. Require just ONE marked symbol across the
      // hand and menu, including all three samples of that six.
      bool single=sharedInk!=null && sharedInk.Length==3 && sharedInk.All(x=>x>=0 && x<=2) &&
          common<.175 && other-common>.055 && common<.75*other &&
          best.All(x=>x<.270) && gaps.All(x=>x>.025) && gaps.Average()>.035;
      if(!close && !clear && !single)return -1;
      int rich=handRed[0]>handRed[1]?0:1;
      foreach(var red in new[]{handRed,menuRed}) {
        if(red[rich]>160 || red[1-rich]<0)return -1;
        close=close && red[rich]>=16 && red[1-rich]<=4;
        clear=clear && red[rich]-red[1-rich]>=12 && red[1-rich]<=2;
        single=single && red[rich]>=16 && red[1-rich]<=2;
      }
      int hi=Math.Max(handRed[rich],menuRed[rich]),lo=Math.Min(handRed[rich],menuRed[rich]);
      if(!((close || single) && hi<=2*lo) && !(clear && 3*hi<=4*lo))return -1;
      return Array.IndexOf(names,wanted);
    }
    static int RedCount(Picture pic,int x,int y,int w,int h) {
      return Glyph(pic,x,y,w,h,true).Count(c=>c==2);
    }
    // Three ordinary runs on a discard d use the pairs (d-2,d-1),
    // (d-1,d+1), (d+1,d+2). The inner symbols occur twice in the menu.
    // Try all group orders and both orientations of each group. A shared
    // symbol has to match its counterpart more closely than any other tile.
    public static int MatchThree(string[][] choices,string wanted,
        List<Dictionary<string,double>> costs,double[,] distances) {
      if(choices.Length!=3 || costs.Count!=6 || distances.GetLength(0)!=6 ||
          distances.GetLength(1)!=6 || choices.Any(a=>a==null || a.Length!=2))return -1;
      var tiles=choices.SelectMany(a=>a).Distinct().ToArray();
      if(tiles.Length!=4 || tiles.Any(t=>String.IsNullOrEmpty(t)||t.Length!=2 ||
          t[0]<'1'||t[0]>'9'||!"mps".Contains(t[1])||t[1]!=tiles[0][1]))return -1;
      var ids=choices.Select(a=>String.Join("|",a.OrderBy(t=>t))).ToArray();
      int aim=Array.IndexOf(ids,wanted);
      if(aim<0 || ids.Distinct().Count()!=3 || !Enumerable.Range(3,5).Any(d=>
          choices.All(a=>a[0]!=a[1] && a.All(t=>t[0]-'0'!=d) &&
          Math.Max(d,a.Max(t=>t[0]-'0'))-Math.Min(d,a.Min(t=>t[0]-'0'))==2)))return -1;
      if(costs.Any(c=>tiles.Any(t=>!c.ContainsKey(t)||!(c[t]>=0 && c[t]<=1))))return -1;
      double[] scores={10,10,10};
      bool[] supported=new bool[3];
      for(int a=0;a<3;a++)for(int b=0;b<3;b++)if(a!=b) {
        var order=new[]{a,b,3-a-b};
        int hit=Array.IndexOf(order,aim);
        for(int flip=0;flip<8;flip++) {
          string[] label=new string[6];
          for(int i=0;i<6;i++)label[i]=choices[order[i/2]][(i%2)^((flip>>(i/2))&1)];
          double hand=0,shared=0;
          bool ok=true;
          for(int i=0;i<6;i++) {
            double cost=costs[i][label[i]];
            hand+=cost;
            if(cost>.345 || cost-costs[i].Values.Min()>.085)ok=false;
            for(int j=i+1;j<6;j++)if(label[i]==label[j]) {
              double same=distances[i,j],other=1;
              if(!(same>=0 && same<=1))return -1;
              shared+=same;
              for(int k=0;k<6;k++)if(k!=i && k!=j)
                other=Math.Min(other,Math.Min(distances[i,k],distances[j,k]));
              if(!(same<.195 && other-same>.042 && same<.78*other))ok=false;
            }
          }
          // Include less plausible assignments in the runner-up check.
          // A failed guard must never turn a near tie into an easy win.
          double score=hand/6+.30*shared/2;
          if(score<scores[hit]) {
            scores[hit]=score;
            double target=costs[2*hit][label[2*hit]]+costs[2*hit+1][label[2*hit+1]];
            supported[hit]=ok && hand/6<.264 && target/2<.275;
          }
        }
      }
      int best=Array.IndexOf(scores,scores.Min());
      return supported[best] && scores.OrderBy(x=>x).Skip(1).First()-scores[best]>.017 ? best : -1;
    }
    // Of two or three legal runs, just one includes the red five.
    // Only select that specific run, and only when the hand AND its
    // menu tile have uniquely strong red ink. Do not infer menu order.
    public static int MatchOnlyRed(string[] names,double[] best,double[] gaps,string wanted,
        int hand,int handOther,int[] menu) {
      int n=names.Length,hit=Array.IndexOf(names,wanted);
      if(n<2 || n>3 || best.Length!=n || gaps.Length!=n || menu.Length!=2*n ||
          hit<0 || names.Distinct().Count()!=n || !wanted.Contains("0") ||
          !best.All(x=>x>=0 && x<.265) || !gaps.All(x=>x>.012 && x<=1) ||
          gaps[hit]<=.038 || gaps.Average()<=.024)return -1;
      var pairs=names.Select(s=>s.Split('|')).ToArray();
      var tiles=pairs.SelectMany(p=>p).ToArray();
      if(pairs.Any(p=>p.Length!=2) || tiles.Count(t=>t.StartsWith("0"))!=1 ||
          tiles.Any(t=>t.Length!=2 || t[1]!=tiles[0][1] || !"mps".Contains(t[1]) ||
            t[0]<'0' || t[0]>'9' || t[0]=='5'))return -1;
      var runs=pairs.Select(p=>p.Select(t=>t[0]=='0'?5:t[0]-'0').OrderBy(i=>i).ToArray()).ToArray();
      if(runs.Select(a=>10*a[0]+a[1]).Distinct().Count()!=n ||
          !Enumerable.Range(1,9).Any(d=>runs.All(a=>a[0]!=a[1] && !a.Contains(d) &&
            Math.Max(a[1],d)-Math.Min(a[0],d)==2)))return -1;
      if(hand<32 || hand>220 || handOther<0 || hand-handOther<20 || hand<2*handOther ||
          !menu.All(x=>x>=0 && x<=220))return -1;
      int peak=menu.Max(),second=menu.OrderByDescending(x=>x).Skip(1).First();
      if(peak<32 || peak-second<20 || peak<2*second || Array.IndexOf(menu,peak)/2!=hit ||
          Math.Max(peak,hand)>2*Math.Min(peak,hand))return -1;
      return hit;
    }
    // Here both runs use the SAME red five. Colour checks the location
    // of that shared tile, not which group to click. Only the other
    // glyphs can disambiguate the groups.
    public static int MatchSharedRed(string[] names,double[] best,double[] gaps,string wanted,
        double common,double other,int hand,int[] anchor,int[] partner) {
      if(names.Length!=2 || best.Length!=2 || gaps.Length!=2 || anchor.Length!=2 || partner.Length!=2)return -1;
      int hit=Array.IndexOf(names,wanted);
      if(hit<0 || !best.All(x=>x>=0 && x<.270) || !gaps.All(x=>x>.014 && x<=1) ||
          !(gaps[hit]>.070 && gaps.Average()>.040 && common>=0 && common<.135 &&
          other<=1 && other-common>.105 && common<other*.60))return -1;
      var shared=names[0].Split('|').Intersect(names[1].Split('|')).ToArray();
      if(shared.Length!=1 || shared[0].Length!=2 || shared[0][0]!='0' || !"mps".Contains(shared[0][1]) ||
          !AlternateRuns(names.Select(n=>n.Replace('0','5')).ToArray(),shared[0][1]))return -1;
      var ink=new[]{hand,anchor[0],anchor[1]};
      if(ink.Min()<32 || ink.Max()>220 || ink.Max()>2*ink.Min())return -1;
      for(int i=0;i<2;i++)
        if(partner[i]<0 || anchor[i]-partner[i]<20 || anchor[i]<2*partner[i])return -1;
      return hit;
    }
    public static bool Choose(Picture pic,Frame f,out Point hit,out string note) {
      bool detected;
      return Choose(pic,f,out hit,out note,out detected);
    }
    public static bool Choose(Picture pic,Frame f,out Point hit,out string note,out bool detected) {
      detected=false;
      hit=Point.Empty;note="组合待确认";
      if(f.choices.Length<2||f.choices.Length>6||f.own.Length!=2||!pic.HasBoardAndTimer())return false;
      var refs=new Dictionary<string,byte[][]>();
      var tiles=f.choices.SelectMany(a=>a).Distinct().ToArray();
      bool mixed=tiles.Any(t=>t.StartsWith("0")&&tiles.Contains("5"+t[1]));
      foreach(string t in tiles) {
        int i=Array.IndexOf(f.hand,t);
        if(i<0)return false;
        refs[t]=new double[]{.90,.95,1,1.05,1.10}.Select(scale=>
          Glyph(pic,pic.X(Picture.TileX(i,f.hand.Length,f.separate)),pic.Y(Picture.FaceY),
            pic.Y(.087*scale),pic.Y(.123*scale),mixed)).ToArray();
      }
      int handContrast=0;
      if(mixed)foreach(string t in tiles.Where(v=>v.StartsWith("0")&&tiles.Contains("5"+v[1]))) {
        var red=refs[t][2].Count(c=>c==2);
        var normal=refs["5"+t[1]][2].Count(c=>c==2);
        if(red-normal<12){note="无法区分手牌中的普通五与赤五";return false;}
        handContrast=red-normal;
      }
      int l=pic.X(-.70),r=pic.X(.65);
      var rows=Bands(pic.Y(.48),pic.Y(.85),pic.Y(.011),pic.Y(.077),y=>{
        int n=0;
        for(int x=l;x<r;x+=3) if(pic.WhiteAt(x,y))n++;
        return n*3>pic.Y(.058*f.choices.Length);
      });
      foreach(var row in rows) {
        if(row.W>pic.Y(.19))continue;
        var groups=Bands(l,r,pic.Y(.013),pic.Y(.096),x=>{
          int n=0;
          for(int y=row.L;y<row.R;y+=2) if(pic.WhiteAt(x,y))n++;
          return n*2>.30*row.W;
        }).Where(g=>g.W<.26*pic.H).ToList();
        note="组合区 "+row.Center+" 高 "+row.W+" 组 "+string.Join(",",groups.Select(g=>g.L+"-"+g.R));
        if(groups.Count!=f.choices.Length)continue;
        detected=true;
        var names=new List<string>();
        var best=new List<double>();
        var gaps=new List<double>();
        var redInk=new List<int>();
        var glyphs=new List<byte[]>();
        var tripleCosts=new List<Dictionary<string,double>>();
        var assigned=new List<string>();
        foreach(var g in groups) {
          var left=Glyph(pic,g.L+g.W/4,row.Center,g.W/2,row.W,mixed);
          var right=Glyph(pic,g.R-g.W/4,row.Center,g.W/2,row.W,mixed);
          if(mixed)redInk.Add(left.Count(c=>c==2)+right.Count(c=>c==2));
          if(f.choices.Any(c=>c.Length!=2))return false;
          var leftCost=refs.ToDictionary(pair=>pair.Key,pair=>pair.Value.Min(sample=>Diff(left,sample)));
          var rightCost=refs.ToDictionary(pair=>pair.Key,pair=>pair.Value.Min(sample=>Diff(right,sample)));
          var tests=f.choices.Select(c=>new {
            id=string.Join("|",c.OrderBy(s=>s)),
            pair=c,
            d=Math.Min(leftCost[c[0]]+rightCost[c[1]],leftCost[c[1]]+rightCost[c[0]])/2
          }).OrderBy(a=>a.d).ToArray();
          if(!mixed && f.type==2 && groups.Count==2) {
            var pair=tests[0].pair;
            int first=leftCost[pair[0]]+rightCost[pair[1]]<leftCost[pair[1]]+rightCost[pair[0]]?0:1;
            assigned.Add(pair[first]);assigned.Add(pair[1-first]);
            glyphs.Add(left);glyphs.Add(right);
          }
          if(f.type==2 && groups.Count==3 && !tiles.Any(t=>t.StartsWith("0"))) {
            tripleCosts.Add(leftCost);tripleCosts.Add(rightCost);
            glyphs.Add(left);glyphs.Add(right);
          }
          note+=" "+tests[0].id+" "+tests[0].d.ToString("0.000")+"/"+tests[1].d.ToString("0.000");
          names.Add(tests[0].id);
          best.Add(tests[0].d);
          gaps.Add(tests[1].d-tests[0].d);
        }
        string wanted=string.Join("|",f.own.OrderBy(s=>s));
        int index=Match(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted);
        if(index<0 && tripleCosts.Count==6) {
          var d=new double[6,6];
          for(int i=0;i<6;i++)for(int j=i+1;j<6;j++)
            d[i,j]=d[j,i]=(Diff(glyphs[i],glyphs[j])+Diff(glyphs[j],glyphs[i]))/2;
          index=MatchThree(f.choices,wanted,tripleCosts,d);
          note+=index>=0?" 三组共有牌已核对":" 三组共有牌不明确";
        }
        if(index<0 && mixed && f.type==2 && groups.Count==2) {
          index=MatchFives(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,redInk.ToArray(),handContrast);
          note+=" 赤五核对 "+string.Join(",",redInk)+" 手牌差 "+handContrast;
        }
        if(index<0 && !mixed && f.type==2 && groups.Count<=3 && wanted.Contains("0") &&
            f.choices.SelectMany(c=>c).Count(t=>t.StartsWith("0"))==1) {
          int hand=0,other=0;
          foreach(var t in tiles) {
            int pos=Array.IndexOf(f.hand,t);
            int ink=RedCount(pic,pic.X(Picture.TileX(pos,f.hand.Length,f.separate)),
              pic.Y(Picture.FaceY),pic.Y(.087),pic.Y(.123));
            if(t.StartsWith("0"))hand=ink;else other=Math.Max(other,ink);
          }
          var menu=groups.SelectMany(g=>new[]{
            RedCount(pic,g.L+g.W/4,row.Center,g.W/2,row.W),
            RedCount(pic,g.R-g.W/4,row.Center,g.W/2,row.W)}).ToArray();
          index=MatchOnlyRed(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,hand,other,menu);
          note+=" 单组赤五 手牌 "+hand+"/"+other+" 菜单 "+string.Join(",",menu);
          if(index>=0)note+=" 已核对唯一赤五";
        }
        if(index<0 && glyphs.Count==4) {
          double common=1,other=1;
          for(int i=0;i<2;i++)for(int j=2;j<4;j++) {
            double distance=Diff(glyphs[i],glyphs[j]);
            if(assigned[i]==assigned[j])common=distance;
            else other=Math.Min(other,distance);
          }
          index=MatchShared(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,common,other);
          note+=" 共有牌 "+common.ToString("0.000")+"/"+other.ToString("0.000");
          if(index<0) {
            index=MatchCircles(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,common,other);
            if(index>=0)note+=" 筒子交叉核对";
          }
          if(index<0) {
            index=MatchCharacters(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,common,other);
            if(index>=0)note+=" 万子交叉核对";
          }
          if(index<0 && names[0]!=names[1] && assigned.Count(t=>t[0]=='0')==2) {
            var red=assigned.First(t=>t[0]=='0');
            int pos=Array.IndexOf(f.hand,red);
            int hand=RedCount(pic,pic.X(Picture.TileX(pos,f.hand.Length,f.separate)),
              pic.Y(Picture.FaceY),pic.Y(.087),pic.Y(.123));
            var anchor=new int[2];var partner=new int[2];
            for(int k=0;k<2;k++) {
              var g=groups[k];
              int left=RedCount(pic,g.L+g.W/4,row.Center,g.W/2,row.W);
              int right=RedCount(pic,g.R-g.W/4,row.Center,g.W/2,row.W);
              bool redOnLeft=assigned[2*k]==red;
              anchor[k]=redOnLeft?left:right;
              partner[k]=redOnLeft?right:left;
            }
            index=MatchSharedRed(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,common,other,hand,anchor,partner);
            note+=" 共有赤五 手牌 "+hand+" 菜单 "+string.Join(",",anchor)+" 另两张 "+string.Join(",",partner);
            if(index>=0)note+=" 已核对共有赤五";
          }
          if(index<0 && AlternateRuns(names.ToArray(),'s')) {
            var handRed=new int[2];var menuRed=new int[2];
            var sharedInk=new int[3];
            for(int k=0;k<2;k++) {
              var g=groups[k];
              // The two candidates share exactly one symbol. Exclude it
              // even if it appears on opposite sides of the two groups.
              int slot=assigned.Count(t=>t==assigned[2*k])==1?0:1;
              int pos=Array.IndexOf(f.hand,assigned[2*k+slot]);
              handRed[k]=RedCount(pic,pic.X(Picture.TileX(pos,f.hand.Length,f.separate)),
                pic.Y(Picture.FaceY),pic.Y(.087),pic.Y(.123));
              menuRed[k]=RedCount(pic,slot==0?g.L+g.W/4:g.R-g.W/4,row.Center,g.W/2,row.W);
              if(k==0) {
                int sharedPos=Array.IndexOf(f.hand,assigned[1-slot]);
                sharedInk[0]=RedCount(pic,pic.X(Picture.TileX(sharedPos,f.hand.Length,f.separate)),
                  pic.Y(Picture.FaceY),pic.Y(.087),pic.Y(.123));
              }
              sharedInk[k+1]=RedCount(pic,slot==0?g.R-g.W/4:g.L+g.W/4,row.Center,g.W/2,row.W);
            }
            index=MatchBamboo(names.ToArray(),best.ToArray(),gaps.ToArray(),wanted,common,other,handRed,menuRed,sharedInk);
            note+=" 索子异牌红色 手牌 "+string.Join(",",handRed)+" 菜单 "+string.Join(",",menuRed)+
              " 共有牌红色 "+string.Join(",",sharedInk);
            if(index>=0)note+=" 索子交叉核对";
          }
        }
        if(index>=0){hit=new Point(groups[index].Center,row.Center);return true;}
      }
      return false;
    }
  }
}
