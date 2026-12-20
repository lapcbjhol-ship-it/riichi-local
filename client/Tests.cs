using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;

namespace Practice {
  static class Tests {
    public static void MarkBamboo(Graphics g,int x,int y,int w,int h,int k) {
      g.FillRectangle(Brushes.White,x-w/2,y-h/2,w,h);
      Brush ink=k==0?Brushes.Red:Brushes.DarkGreen;
      int cols=k==6?3:2,rows=k==8?4:2;
      for(int i=0;i<cols;i++)for(int j=0;j<rows;j++) {
        int u=x+(i*2-cols+1)*w/(3*cols),v=y+(j*2-rows+1)*h/(3*rows);
        g.FillRectangle(ink,u-w/14,v-h/(4*rows),w/7,h/(2*rows));
      }
      if(k==0||k==5)g.FillRectangle(ink,x-w/14,y-h/9,w/7,h/5);
    }
    static void VerifySharedMenuImage() {
      var f=new Frame{type=2,hand="2m 6m 7m 2p 0p 5p 8p 2s 3s 5s 6s 8s 8s".Split(' '),
        choices=new[]{new[]{"5s","6s"},new[]{"6s","8s"}},own=new[]{"5s","6s"}};
      // At this size the menu tiles and the hand use different scales.
      // Smudge the hand's six so the first comparison alone is inconclusive.
      foreach(bool flip in new[]{false,true})using(var bitmap=new Bitmap(2762,1478)) {
        using(var g=Graphics.FromImage(bitmap)) {
          g.Clear(Color.FromArgb(35,58,72));
          g.FillRectangle(Brushes.LimeGreen,23,715,77,64);
          g.FillRectangle(Brushes.Cyan,1300,540,142,38);
          g.FillRectangle(Brushes.White,2100,1075,125,66);
          for(int j=9;j<f.hand.Length;j++) {
            int x=(int)Math.Round(1381+1478*Picture.TileX(j,f.hand.Length,false));
            MarkBamboo(g,x,1357,129,182,f.hand[j][0]-'0');
            if(j==10)g.FillRectangle(Brushes.DarkGreen,x-48,1290,96,135);
          }
          for(int j=0;j<2;j++) {
            var tags=f.choices[flip?1-j:j];
            int x=j==0?1216:1490;
            MarkBamboo(g,x-54,1053,108,154,tags[0][0]-'0');
            MarkBamboo(g,x+54,1053,108,154,tags[1][0]-'0');
          }
        }
        Point p;string note;
        Safety.Need(Menu.Choose(new Picture(bitmap),f,out p,out note) && note.Contains("共有牌") &&
          Math.Abs(p.X-(flip?1490:1216))<5,"需要按共有六索核对两组菜单 "+note);
      }
    }
    static void MarkTile(Graphics g,int x,int y,int w,int h,Brush b,bool alt) {
      g.FillRectangle(Brushes.White,x-w/2,y-h/2,w,h);
      if(alt) {
        g.FillRectangle(b,x-w/3,y-h/4,2*w/3,h/6);
        g.FillRectangle(b,x-w/3,y+h/12,2*w/3,h/6);
      }
      else g.FillRectangle(b,x-w/5,y-h/4,2*w/5,h/2);
    }
    static void VerifyMenu(Bitmap bitmap,Picture screen) {
      var f=new Frame{hand=new string[]{"0p","5p","6p","9p","1s","2s","3s","4s","5s","6s","1z","2z","3z"},
        choices=new string[][]{new string[]{"0p","6p"},new string[]{"5p","6p"}},type=2};
      int w=screen.Y(.073),h=screen.Y(.104),y=screen.Y(.71);
      int[] x={screen.X(-.19),screen.X(.025)};
      using(var g=Graphics.FromImage(bitmap)) {
        g.FillRectangle(Brushes.Black,screen.X(-.72),screen.Y(.53),screen.Y(1.13),screen.Y(.32));
        for(int i=0;i<3;i++)
          MarkTile(g,screen.X(Picture.TileX(i,13,false)),screen.Y(Picture.FaceY),
            screen.Y(.087),screen.Y(.123),i==0?Brushes.Red:Brushes.Black,i==2);
        for(int i=0;i<2;i++) {
          MarkTile(g,x[i]-w/2,y,w,h,i==1?Brushes.Red:Brushes.Black,false);
          MarkTile(g,x[i]+w/2,y,w,h,Brushes.Black,true);
        }
        Point p;string note;
        for(int i=0;i<2;i++) {
          f.own=f.choices[i];
          Safety.Need(Menu.Choose(new Picture(bitmap),f,out p,out note) &&
            Math.Abs(p.X-x[1-i])<w/3,"赤五与普通五组合定位失败 "+note);
        }
        MarkTile(g,x[0]-w/2,y,w,h,Brushes.Red,false);
        Safety.Need(!Menu.Choose(new Picture(bitmap),f,out p,out note),"组合不唯一时禁止点击");
      }
    }
    static void VerifyButtons(Bitmap bitmap,Picture screen) {
      var options=new Frame{type=0,legal=new int[]{2}};
      string note;
      Point p;
      using(var g=Graphics.FromImage(bitmap)) {
        int h=screen.H;
        Action<int,Brush> draw=(i,brush)=>{
          int x=screen.X(Picture.ButtonX(i)),y=screen.Y(Picture.ButtonY);
          g.FillRectangle(brush,x-h/10,y-h/26,h/5,h/13);
          g.FillRectangle(Brushes.White,x-h/70,y-h/38,h/35,h/19);
        };
          foreach(int type in new int[]{2,3,4,5,6,7,8,9,10,11}) {
          draw(0,Brushes.Black);
          draw(1,type==2?Brushes.LimeGreen:type==3?Brushes.RoyalBlue:
              type<=6?Brushes.MediumOrchid:Brushes.Red);
          if(type>=7)g.FillRectangle(Brushes.Gold,screen.X(Picture.ButtonX(1))-(int)(.08*h),screen.Y(.735),h/20,h/20);
          var photo=new Picture(bitmap);
          options.legal=new int[]{type};options.type=type;
          Safety.Need(photo.Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(1)),
            "动作按钮校验失败 "+type+" "+note);
          options.type=0;
          Safety.Need(photo.Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(0)),"跳过按钮校验失败");
        }
          foreach(int north in new[]{1,2}) {
            int other=3-north;
            options.type=11;options.legal=new int[]{1,7,11};
            draw(north,Brushes.RoyalBlue);
            draw(other,Brushes.Red);
            g.FillRectangle(Brushes.Gold,screen.X(Picture.ButtonX(other))-(int)(.08*h),screen.Y(.735),h/20,h/20);
            Safety.Need(new Picture(bitmap).Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(north)),
              "拔北与立直按钮区分失败 "+note);
            draw(other,Brushes.RoyalBlue);
            Safety.Need(!new Picture(bitmap).Choice(options,out p,out note),"不应猜测拔北位置");
            options.legal=new int[]{1,4,11};draw(other,Brushes.MediumOrchid);
            Safety.Need(new Picture(bitmap).Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(north)),
              "拔北与暗杠按钮区分失败 "+note);
          }
          draw(1,Brushes.MediumOrchid);draw(2,Brushes.RoyalBlue);
        options.legal=new int[]{3,5};
        var multiple=new Picture(bitmap);
        options.type=3;
        Safety.Need(multiple.Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(2)),"碰与杠混淆");
        options.type=5;
        Safety.Need(multiple.Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(1)),"明杠位置不符");
        draw(2,Brushes.MediumOrchid);
        Safety.Need(!new Picture(bitmap).Choice(options,out p,out note),"多个相同按钮时不应猜测");
        options.legal=new int[]{2,3};
        foreach(int pon in new[]{1,2}) {
          int chi=3-pon;
          draw(pon,Brushes.RoyalBlue);draw(chi,Brushes.LimeGreen);
          int x=screen.X(Picture.ButtonX(chi)),y=screen.Y(Picture.ButtonY);
          g.FillRectangle(Brushes.Cyan,x-h/12,y-h/40,h/45,h/20);
          var both=new Picture(bitmap);
          var stats=both.Button(chi);
          Safety.Need(stats.P(stats.Cyan)>52 && stats.Blue==0,"吃牌按钮应包含易混的青色高光");
          options.type=3;
          Safety.Need(both.Choice(options,out p,out note)&&p.X==screen.X(Picture.ButtonX(pon)),
            "吃碰同时出现时，应选蓝色碰按钮 "+note);
          options.type=2;
          Safety.Need(both.Choice(options,out p,out note)&&p.X==x,"吃碰同时出现时，应选绿色吃按钮");
          draw(pon,Brushes.Black);options.type=3;
          Safety.Need(!new Picture(bitmap).Choice(options,out p,out note),"不能把吃的青色高光当作碰");
        }
        draw(1,Brushes.RoyalBlue);draw(2,Brushes.RoyalBlue);
        Safety.Need(!new Picture(bitmap).Choice(options,out p,out note),"碰按钮不唯一时不应点击");
        draw(0,Brushes.LimeGreen);
        options.type=0;
        Safety.Need(!new Picture(bitmap).Choice(options,out p,out note),"跳过按钮缺失时不应点击");
      }
    }
    static void VerifySharedChoice() {
      // Hand-to-menu costs observed with 56s and 68s. The last two
      // distances are synthetic probes of the independent menu comparison.
      var names=new[]{"5s|6s","6s|8s"};
      var costs=new[]{.253,.268};
      var gaps=new[]{.297-.253,.287-.268};
      Safety.Need(Menu.Match(names,costs,gaps,names[0])<0,"原字形检查应拒绝高误差");
      Safety.Need(Menu.MatchShared(names,costs,gaps,names[0],.028,.184)==0,"五六索吃七索未被确认");
      Safety.Need(Menu.MatchShared(names.Reverse().ToArray(),costs.Reverse().ToArray(),
        gaps.Reverse().ToArray(),names[0],.028,.184)==1,"调换菜单后仍须选择五六索");
      Safety.Need(Menu.MatchShared(names,costs,gaps,names[1],.028,.184)<0,"不能选仅有微小优势的目标");
      Safety.Need(Menu.MatchShared(names,costs,gaps,names[0],.028,.067)<0,"不唯一的共有牌不能点击");
      Safety.Need(Menu.MatchShared(names,costs,gaps,names[0],.115,.20)<0,"共有牌图样必须一致");
      Safety.Need(Menu.MatchShared(names,new[]{.29,.27},gaps,names[0],.01,.22)<0,"手牌图样差异过大");
      Safety.Need(Menu.MatchShared(new[]{names[0],names[0]},costs,gaps,names[0],.01,.22)<0,"不能把两组认作同一组合");
      Safety.Need(Menu.MatchShared(new[]{names[0],"8s|9s"},costs,gaps,names[0],.01,.22)<0,"必须恰有一张共有牌");
      Safety.Need(Menu.MatchShared(new[]{"0s|6s",names[0]},costs,gaps,names[0],.01,.22)<0,"赤五不能按普通五处理");
    }
    static void VerifyCharacters() {
      // 46m vs 67m on 5m, as measured by the 16 x 22 mask. The log
      // rounds the margin to .023, which is slightly above its true value.
      var ids=new[]{"4m|6m","6m|7m"};
      var best=new[]{51.0/352,32.0/352};
      var gaps=new[]{59.0/352-best[0],44.0/352-best[1]};
      double shared=14.0/352,other=31.0/352;
      Safety.Need(Menu.Match(ids,best,gaps,ids[0])<0 &&
        Menu.MatchShared(ids,best,gaps,ids[0],shared,other)<0,"应复现四六万吃五万时的歧义");
      for(int i=0;i<2;i++) {
        Safety.Need(Menu.MatchCharacters(ids,best,gaps,ids[i],shared,other)==i,"两组六万应一致");
        Safety.Need(Menu.MatchCharacters(ids.Reverse().ToArray(),best.Reverse().ToArray(),
          gaps.Reverse().ToArray(),ids[i],shared,other)==1-i,"万子选组不能依赖菜单顺序");
      }
      foreach(var wrong in new[]{"0m|6m","4p|6p","6m|7m","6m|6m","1m|6m","4m|7m","4m|5m"})
        Safety.Need(Menu.MatchCharacters(new[]{wrong,ids[1]},best,gaps,ids[1],shared,other)<0,"非法万子组合 "+wrong);
      Safety.Need(Menu.MatchCharacters(ids,best,gaps,"3m|4m",shared,other)<0,"不能点击未知组合");
      Safety.Need(Menu.MatchCharacters(ids,best,gaps,ids[0],shared,.083)<0,"共有牌优势不足");
      Safety.Need(Menu.MatchCharacters(ids,best,gaps,ids[0],.049,.095)<0,"共有牌仍过于相似");
      Safety.Need(Menu.MatchCharacters(ids,best,gaps,ids[0],.051,.2)<0,"共有牌误差过大");
      Safety.Need(Menu.MatchCharacters(ids,new[]{.157,.091},gaps,ids[0],shared,other)<0,"手牌误差过大");
      Safety.Need(Menu.MatchCharacters(ids,best,new[]{.020,.055},ids[0],shared,other)<0,"目标组合不清晰");
      Safety.Need(Menu.MatchCharacters(ids,best,new[]{.023,.024},ids[0],shared,other)<0,"两组优势不足");
      Safety.Need(Menu.MatchCharacters(ids,best,new[]{.023,double.NaN},ids[0],shared,other)<0,"无效字形分数");
    }
    static void VerifyCircles() {
      // Recorded pinzu scores. The underdetermined left-hand group should
      // not be selected even though the right-hand one is well separated.
      var ids=new[]{"3p|5p","5p|6p"};
      var costs=new[]{.264,.253};
      var gaps=new[]{.268-.264,.338-.253};
      Safety.Need(Menu.Match(ids,costs,gaps,ids[1])<0 &&
        Menu.MatchShared(ids,costs,gaps,ids[1],.196,.321)<0,"旧检查没有复现筒子歧义");
      Safety.Need(Menu.MatchCircles(ids,costs,gaps,ids[1],.196,.321)==1,"五六筒吃四筒未识别");
      Safety.Need(Menu.MatchCircles(ids.Reverse().ToArray(),costs.Reverse().ToArray(),
        gaps.Reverse().ToArray(),ids[1],.196,.321)==0,"不能依赖组合顺序");
      Safety.Need(Menu.MatchCircles(ids,costs,gaps,ids[0],.196,.321)<0,"不应选择字形接近的目标");
      Safety.Need(Menu.MatchCircles(ids,costs,gaps,ids[1],.196,.287)<0,"重复牌不清晰");
      Safety.Need(Menu.MatchCircles(ids,costs,gaps,ids[1],.215,.390)<0,"重复牌图案差异过大");
      Safety.Need(Menu.MatchCircles(ids,costs,new[]{0,.085},ids[1],.196,.321)<0,"存在同分选项");
      Safety.Need(Menu.MatchCircles(ids,new[]{.264,.288},gaps,ids[1],.196,.321)<0,"手牌差异过大");
      foreach(var other in new[]{"0p|5p","5p|6p","5p|5p","7p|9p","1p|5p","3s|5s"})
        Safety.Need(Menu.MatchCircles(new[]{other,ids[1]},costs,gaps,ids[1],.196,.321)<0,"不能混用组合 "+other);
      var f=new Frame{eventKind="discard",type=2,choices=new[]{new[]{"3p","5p"},new[]{"5p","6p"}},
        legal=new[]{2},age=3500,remaining=21500};
      Safety.Need(Player.ObserveOnly(f,true,2) && !Player.ObserveOnly(f,true,1) &&
        !Player.ObserveOnly(f,false,3),"仅在菜单出现后才允许等待");
      f.age=2200;
      Safety.Need(!Player.ObserveOnly(f,true,3),"不应过早放弃选牌");
      f.remaining=1400;
      Safety.Need(Player.ObserveOnly(f,true,3),"剩余时间不足时不应再尝试选择");
      f.legal=new[]{2,9};
      Safety.Need(!Player.ObserveOnly(f,true,3),"荣和选项不能走吃牌超时路径");
    }
    static void MarkClosePair(Graphics g,int x,int y,int w,int h,string tile,bool invert) {
      bool red=(tile=="9s")!=invert;
      MarkTile(g,x,y,w,h,red?Brushes.DarkRed:Brushes.DarkGreen,tile=="7s");
      if(tile=="9s") {
        int height=w==108?h/3:h/6;
        g.FillRectangle(Brushes.DarkGreen,x+w/4,y-height/2,w==108?w/6:w/9,height);
      }
    }
    static void MarkSharedRed(Graphics g,int x,int y,int w,int h,string tile,bool invert) {
      // Recolour the same marks without changing their silhouettes.
      var ink=(tile=="0s")!=invert?Brushes.DarkRed:Brushes.DarkGreen;
      g.FillRectangle(Brushes.White,x-w/2,y-h/2,w,h);
      if(tile=="0s")MarkTile(g,x,y,w,h,ink,true);
      else if(tile=="3s") {
        foreach(int side in new[]{-1,1})
          g.FillRectangle(ink,x+side*w/3-w/16,y-h/5,w/8,2*h/5);
      } else {
        // The second symbol looks much heavier in the menu.
        int width=w==108?3*w/4:3*w/8,height=w==108?3*h/5:2*h/5;
        g.FillRectangle(ink,x-width/2,y-height/2,width,height);
      }
    }
    static void VerifyBambooImage(bool sharedRed) {
      var f=sharedRed?new Frame{type=2,hand="1m 4m 8m 9m 1p 3p 6p 8p 1s 3s 0s 6s 6s".Split(' '),
        choices=new[]{new[]{"3s","0s"},new[]{"0s","6s"}}}:
        new Frame{type=2,hand="1m 4m 8m 9m 1p 3p 6p 8p 1s 6s 7s 9s 9s".Split(' '),
        choices=new[]{new[]{"6s","7s"},new[]{"7s","9s"}}};
      Action<Graphics,int,int,int,int,string,bool> mark=MarkClosePair;
      if(sharedRed)mark=MarkSharedRed;
      foreach(bool swap in new[]{false,true})foreach(bool invert in new[]{false,true})
        foreach(bool reverseTiles in new[]{false,true})
        using(var bitmap=new Bitmap(2762,1478)) {
          using(var g=Graphics.FromImage(bitmap)) {
            g.Clear(Color.FromArgb(35,58,72));
            g.FillRectangle(Brushes.LimeGreen,23,715,77,64);
            g.FillRectangle(Brushes.Cyan,1300,540,142,38);
            g.FillRectangle(Brushes.White,2100,1075,125,66);
            for(int j=9;j<f.hand.Length;j++)
              mark(g,(int)Math.Round(1381+1478*Picture.TileX(j,f.hand.Length,false)),
                1357,129,182,f.hand[j],false);
            for(int j=0;j<2;j++) {
              var pair=f.choices[swap?1-j:j];
              int x=j==0?1216:1490;
              mark(g,x-54,1053,108,154,pair[reverseTiles?1:0],invert);
              mark(g,x+54,1053,108,154,pair[reverseTiles?0:1],invert);
            }
          }
          var pic=new Picture(bitmap);
          for(int k=0;k<(sharedRed?1:2);k++) {
            f.own=f.choices[k];
            Point p;string note;
            bool found=Menu.Choose(pic,f,out p,out note);
            Safety.Need(invert ? !found : found && note.Contains(sharedRed?"已核对共有赤五":"索子交叉核对") &&
              Math.Abs(p.X-((swap?1-k:k)==0?1216:1490))<5,"索子近似字形与异牌色差校验失败 "+note);
          }
        }
    }
    static void VerifyBambooInk() {
      // The two costs, margins and shared-symbol distances are from a
      // missed 67s call on 8s. Ink counts are synthetic, never inferred
      // from the old log, which recorded only black-and-white distances.
      var ids=new[]{"6s|7s","7s|9s"};
      var costs=new[]{.196,.180};
      var gaps=new[]{.209-.196,.185-.180};
      var hand=new[]{0,34};var menu=new[]{2,37};
      Safety.Need(Menu.Match(ids,costs,gaps,ids[0])<0 &&
        Menu.MatchShared(ids,costs,gaps,ids[0],.040,.099)<0,"需要复现六七索与七九索的字形歧义");
      for(int i=0;i<2;i++) {
        Safety.Need(Menu.MatchBamboo(ids,costs,gaps,ids[i],.040,.099,hand,menu)==i,"索子异牌颜色核对失败");
        Safety.Need(Menu.MatchBamboo(ids.Reverse().ToArray(),costs.Reverse().ToArray(),gaps.Reverse().ToArray(),
          ids[i],.040,.099,new[]{34,0},new[]{37,2})==1-i,"不能依赖索子的菜单顺序");
      }
      foreach(var ink in new[]{new[]{0,0},new[]{0,14},new[]{0,80},new[]{26,0},new[]{20,35},new[]{0,222}}) {
        Safety.Need(Menu.MatchBamboo(ids,costs,gaps,ids[0],.040,.099,hand,ink)<0,"菜单颜色冲突或不明显");
        Safety.Need(Menu.MatchBamboo(ids,costs,gaps,ids[0],.040,.099,ink,menu)<0,"手牌颜色冲突或不明显");
      }
      foreach(var wrong in new[]{"0s|7s","5s|7s","6s|7p","7s|9s","6s|8s","7s|7s"})
        Safety.Need(Menu.MatchBamboo(new[]{wrong,ids[1]},costs,gaps,ids[1],.040,.099,hand,menu)<0,"非法索子组合 "+wrong);
      Safety.Need(Menu.MatchBamboo(ids,costs,gaps,"6s|9s",.040,.099,hand,menu)<0,"不能猜选未提供的目标");
      Safety.Need(Menu.MatchBamboo(ids,costs,gaps,ids[0],.182,.102,hand,menu)<0,"首帧共有牌未稳定");
      Safety.Need(Menu.MatchBamboo(ids,costs,gaps,ids[0],.040,.081,hand,menu)<0,"共有牌必须能唯一辨认");
      Safety.Need(Menu.MatchBamboo(ids,new[]{.25,.18},gaps,ids[0],.040,.099,hand,menu)<0,"手牌误差过大");
      Safety.Need(Menu.MatchBamboo(ids,costs,new[]{.015,.0},ids[0],.040,.099,hand,menu)<0,"不允许同分");
      Safety.Need(Menu.MatchBamboo(ids,costs,new[]{.004,.008},ids[0],.040,.099,hand,menu)<0,"两组字形证据都太弱");
    }
    static void VerifySmallBambooMarks() {
      // 45s and 57s on 6s. The first animation frame and the next
      // four identical observations include the measured colour counts.
      var ids=new[]{"4s|5s","5s|7s"};
      var cost=new[]{.261,.206};var gap=new[]{.322-.261,.286-.206};
      var hand=new[]{0,17};var menu=new[]{0,15};
      Safety.Need(Menu.Match(ids,cost,gap,ids[0])<0 &&
        Menu.MatchShared(ids,cost,gap,ids[0],.099,.318)<0,"应复现四五索吃六索时的歧义");
      Safety.Need(Menu.MatchBamboo(ids,new[]{.261,.241},gap,ids[0],.139,.315,hand,menu)<0,"不能接受动画首帧");
      for(int i=0;i<2;i++) {
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[i],.099,.318,hand,menu)==i,"七索小红点应与手牌一致");
        Safety.Need(Menu.MatchBamboo(ids.Reverse().ToArray(),cost.Reverse().ToArray(),gap.Reverse().ToArray(),
          ids[i],.099,.318,new[]{17,0},new[]{15,0})==1-i,"四五索与五七索左右位置可以互换");
      }
      foreach(var bad in new[]{new[]{0,11},new[]{15,0},new[]{6,16},new[]{0,24},new[]{2,13},new[]{0,0}}) {
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.099,.318,hand,bad)<0,"菜单颜色存疑");
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.099,.318,bad,menu)<0,"手牌颜色存疑");
      }
      Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.099,.229,hand,menu)<0,"共有牌优势不足");
      Safety.Need(Menu.MatchBamboo(ids,cost,new[]{.045,.085},ids[0],.099,.318,hand,menu)<0,"一组字形模糊");
      Safety.Need(Menu.MatchBamboo(ids,new[]{.27,.21},gap,ids[0],.099,.318,hand,menu)<0,"牌面误差过大");
      Safety.Need(Menu.MatchBamboo(ids,cost,gap,"4s|7s",.099,.318,hand,menu)<0,"目标不存在");
      // A separate observed 46s / 67s menu had similar colour counts
      // but its common six was still moving on the first observation.
      var moving=new[]{"4s|6s","6s|7s"};
      Safety.Need(Menu.MatchBamboo(moving,new[]{.176,.232},new[]{.139,.082},moving[0],
        .219,.335,new[]{0,19},new[]{0,15})<0,"不能仅凭七索红点提前通过");
      Safety.Need(Menu.Match(moving,new[]{.176,.205},new[]{.139,.102},moving[0])==0,"稳定后可直接按字形选择");
    }
    static void VerifySingleBambooMark() {
      // Observed 56s / 68s on 7s. The shared six's three ink
      // measurements are synthetic. No click if any are missing.
      var ids=new[]{"5s|6s","6s|8s"};
      var cost=new[]{.237,.261};var gap=new[]{.049,.032};
      var hand=new[]{33,0};var menu=new[]{18,0};var plain=new[]{0,0,0};
      Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.148,.213,hand,menu)<0,"不可缺少共有牌颜色");
      Safety.Need(Menu.MatchBamboo(ids,new[]{.237,.287},new[]{.049,.038},ids[0],.219,.261,
        hand,menu,plain)<0,"仍在变化的六索不可点击");
      for(int i=0;i<2;i++) {
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[i],.148,.213,hand,menu,plain)==i,"五六索与六八索应能区分");
        Safety.Need(Menu.MatchBamboo(ids.Reverse().ToArray(),cost.Reverse().ToArray(),gap.Reverse().ToArray(),
          ids[i],.148,.213,new[]{0,33},new[]{0,18},plain)==1-i,"五六索与六八索位置可变");
      }
      foreach(var sample in new[]{new[]{0,0},new[]{17,0,0},new[]{0,15,0},new[]{0,0,15},new[]{-1,0,0}})
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.148,.213,hand,menu,sample)<0,"共有牌也带红色或读数无效");
      foreach(var bad in new[]{new[]{0,18},new[]{18,4},new[]{16,0},new[]{14,0},new[]{0,0}})
        Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.148,.213,hand,bad,plain)<0,"索子异牌颜色不可靠");
      Safety.Need(Menu.MatchBamboo(ids,cost,new[]{.049,.015},ids[0],.148,.213,hand,menu,plain)<0,"不能只看红色");
      Safety.Need(Menu.MatchBamboo(ids,cost,gap,ids[0],.148,.193,hand,menu,plain)<0,"两张六索不能确定");
    }
    static void MarkTriple(Graphics g,int x,int y,int w,int h,string tile,bool invert) {
      if(tile=="0s") {
        g.FillRectangle(Brushes.White,x-w/2,y-h/2,w,h);
        g.FillRectangle(invert?Brushes.DarkGreen:Brushes.DarkRed,x-w/12,y-h*2/5,w/6,h*4/5);
      }
      else if(tile=="6s")MarkSharedRed(g,x,y,w,h,"3s",false);
      else if(tile=="8s")MarkSharedRed(g,x,y,w,h,"6s",false);
      else MarkTile(g,x,y,w,h,invert?Brushes.DarkRed:Brushes.DarkGreen,false);
    }
    static void MarkThree(Graphics g,int x,int y,int w,int h,string tile,bool hand) {
      // Deliberately make the 3 and 6 indistinguishable in the hand. Their
      // menu images differ, and only the 3 occurs in two groups.
      if(tile=="2s")MarkTile(g,x,y,w,h,Brushes.DarkGreen,true);
      else if(tile=="5s")MarkBamboo(g,x,y,w,h,5);
      else {
        MarkTile(g,x,y,w,h,Brushes.DarkGreen,false);
        if(tile=="6s" && !hand)
          g.FillRectangle(Brushes.DarkGreen,x-w/3,y-h/8,2*w/3,h/4);
      }
    }
    static void VerifyThreeRunImage() {
      var f=new Frame{type=2,hand="3m 4m 0m 4p 4p 5p 1s 2s 3s 5s 6s 6z 6z".Split(' '),
        choices=new[]{new[]{"2s","3s"},new[]{"3s","5s"},new[]{"5s","6s"}}};
      int[] xs={1080,1354,1628};
      for(int shift=0;shift<3;shift++)foreach(bool flip in new[]{true,false})
        foreach(bool unclear in new[]{false,true})using(var bitmap=new Bitmap(2762,1478)) {
          using(var g=Graphics.FromImage(bitmap)) {
            g.Clear(Color.FromArgb(35,58,72));
            g.FillRectangle(Brushes.LimeGreen,23,715,77,64);
            g.FillRectangle(Brushes.Cyan,1300,540,142,38);
            g.FillRectangle(Brushes.White,2100,1075,125,66);
            for(int j=7;j<=10;j++)
              MarkThree(g,(int)Math.Round(1381+1478*Picture.TileX(j,13,false)),1357,129,182,f.hand[j],true);
            for(int i=0;i<3;i++) {
              int x=xs[(i+shift)%3];
              var tags=f.choices[i];
              MarkThree(g,x-54,1053,108,154,tags[flip?1:0],unclear);
              MarkThree(g,x+54,1053,108,154,tags[flip?0:1],unclear);
            }
          }
          Point p;string note;
          var pic=new Picture(bitmap);
          for(int i=0;i<3;i++) {
            f.own=f.choices[i];
            bool ok=Menu.Choose(pic,f,out p,out note);
            Safety.Need(unclear?!ok:ok && note.Contains("三组共有牌已核对") && Math.Abs(p.X-xs[(i+shift)%3])<5,
              "三组菜单选牌错误 "+i+" "+unclear+" "+note);
          }
        }
    }
    static void VerifyThreeRuns() {
      var choices=new[]{new[]{"2s","3s"},new[]{"3s","5s"},new[]{"5s","6s"}};
      var keys=choices.SelectMany(p=>p).Distinct().ToArray();
      foreach(var order in new[]{new[]{0,1,2},new[]{0,2,1},new[]{1,0,2},new[]{1,2,0},new[]{2,0,1},new[]{2,1,0}})
        for(int flip=0;flip<8;flip++) {
          int mask=flip;
          var labels=Enumerable.Range(0,6).Select(i=>choices[order[i/2]][i%2^((mask>>(i/2))&1)]).ToArray();
          // Simulated costs. The hand's five and six resemble one another.
          var costs=labels.Select(t=>keys.ToDictionary(k=>k,k=>t==k?.237:
            ("5s6s".Contains(t) && "5s6s".Contains(k)?.240:.333))).ToList();
          var d=new double[6,6];
          for(int i=0;i<6;i++)for(int j=0;j<6;j++)d[i,j]=labels[i]==labels[j]?.049:.235;
          for(int k=0;k<3;k++) {
            var desired=String.Join("|",choices[k]);
            Safety.Need(Menu.MatchThree(choices,desired,costs,d)==Array.IndexOf(order,k),
              "三组吃牌必须核对两张共有牌，不能依赖组序或左右");
          }
          var tied=labels.Select(t=>keys.ToDictionary(k=>k,k=>.239)).ToList();
          Safety.Need(Menu.MatchThree(choices,"5s|6s",tied,d)<0,"左右两端无法区分时禁止点击");
          Safety.Need(Menu.MatchThree(choices,"2s|5s",costs,d)<0,"不能猜选未提供的组合");
          var red=new[]{choices[0],choices[1],new[]{"0s","6s"}};
          Safety.Need(Menu.MatchThree(red,"2s|3s",costs,d)<0,"三组普通牌不能混用赤五");
          var invalid=new[]{choices[0],choices[1],new[]{"2s","6s"}};
          Safety.Need(Menu.MatchThree(invalid,"2s|3s",costs,d)<0,"三组必须来自同一张上家舍牌");
          int x=Array.IndexOf(labels,"3s"),y=Array.LastIndexOf(labels,"3s");
          d[x,y]=d[y,x]=.224;
          Safety.Need(Menu.MatchThree(choices,"5s|6s",costs,d)<0,"两张共有牌必须同时清楚");
        }
    }
    static void VerifyOnlyRedImage() {
      var f=new Frame{type=2,hand="1m 9m 1p 9p 1s 2s 3s 0s 6s 8s 9s 4z 5z".Split(' '),
        choices=new[]{new[]{"0s","6s"},new[]{"6s","8s"},new[]{"8s","9s"}},own=new[]{"0s","6s"}};
      int[] xs={1080,1354,1628};
      for(int offset=0;offset<3;offset++)foreach(bool invert in new[]{false,true})
        foreach(bool flip in new[]{false,true})using(var bitmap=new Bitmap(2762,1478)) {
          using(var g=Graphics.FromImage(bitmap)) {
            g.Clear(Color.FromArgb(35,58,72));
            g.FillRectangle(Brushes.LimeGreen,23,715,77,64);
            g.FillRectangle(Brushes.Cyan,1300,540,142,38);
            g.FillRectangle(Brushes.White,2100,1075,125,66);
            for(int i=7;i<=10;i++)
              MarkTriple(g,(int)Math.Round(1381+1478*Picture.TileX(i,13,false)),1357,129,182,f.hand[i],false);
            for(int i=0;i<3;i++) {
              var tags=f.choices[i];int x=xs[(i+offset)%3];
              MarkTriple(g,x-54,1053,108,154,tags[flip?1:0],invert);
              MarkTriple(g,x+54,1053,108,154,tags[flip?0:1],invert);
            }
          }
          Point p;string note;
          bool ok=Menu.Choose(new Picture(bitmap),f,out p,out note);
          Safety.Need(invert?!ok:ok && note.Contains("已核对唯一赤五") && Math.Abs(p.X-xs[offset])<5,
            "三组菜单的唯一赤五定位失败 "+note);
        }
    }
    static void VerifyOnlyRed() {
      // Three legal calls on 7s. Distances from the last two frames.
      // The prior log lacked colour for three groups, so simulate ink.
      var ids=new[]{"0s|6s","6s|8s","8s|9s"};
      var cost=new[]{.234,.237,.240};var gap=new[]{.052,.019,.020};
      var ink=new[]{99,0,0,0,0,31};
      Safety.Need(Menu.Match(ids,cost,gap,ids[0])<0,"三组赤五歧义未复现");
      foreach(var order in new[]{new[]{0,1,2},new[]{0,2,1},new[]{1,0,2},new[]{1,2,0},new[]{2,0,1},new[]{2,1,0}})
        foreach(bool flip in new[]{true,false}) {
          var screen=order.SelectMany(i=>new[]{ink[2*i+(flip?1:0)],ink[2*i+(flip?0:1)]}).ToArray();
          int hit=Menu.MatchOnlyRed(order.Select(i=>ids[i]).ToArray(),order.Select(i=>cost[i]).ToArray(),
            order.Select(i=>gap[i]).ToArray(),ids[0],108,30,screen);
          Safety.Need(hit==Array.IndexOf(order,0),"唯一赤五必须跟随组合换位");
        }
      Safety.Need(Menu.MatchOnlyRed(ids,cost,gap,ids[1],108,30,ink)<0,"不能推断另两组");
      Safety.Need(Menu.MatchOnlyRed(ids,cost,gap,ids[0],108,61,ink)<0,"手牌红色不足以区分");
      Safety.Need(Menu.MatchOnlyRed(ids,cost,new[]{.020,.04,.03},ids[0],108,30,ink)<0,"目标字形不明确");
      Safety.Need(Menu.MatchOnlyRed(ids,cost,new[]{.063,.04,.01},ids[0],108,30,ink)<0,"非目标组不明确");
      foreach(var bad in new[]{new[]{0,0,0,99,0,31},new[]{99,55,0,0,0,31},new[]{47,0,0,0,0,8},
        new[]{99,0,0,99,0,31},new[]{0,0,0,0,0,0},new[]{99,0,0,0}})
        Safety.Need(Menu.MatchOnlyRed(ids,cost,gap,ids[0],108,30,bad)<0,"菜单中赤五的颜色或位置存疑");
      foreach(var bad in new[]{"0s|8s","6s|8s","8s|6s","1s|2s","8s|8s","5s|6s","8p|9p","4z|5z"})
        Safety.Need(Menu.MatchOnlyRed(new[]{ids[0],ids[1],bad},cost,gap,ids[0],108,30,ink)<0,"不兼容组合 "+bad);
      Safety.Need(Menu.MatchOnlyRed(ids.Take(2).ToArray(),cost.Take(2).ToArray(),gap.Take(2).ToArray(),
        ids[0],108,30,ink.Take(4).ToArray())==0,"两组时也应能单独核实赤五");
    }
    static void VerifySharedRed() {
      // Real grayscale distances on 4s. The previous build did not
      // record colour for this case, so the ink counts are simulated.
      var ids=new[]{"0s|3s","0s|6s"};
      var cost=new[]{.155,.256};var gap=new[]{.237-.155,.281-.256};
      var red=new[]{105,121};var other=new[]{1,3};
      Safety.Need(Menu.Match(ids,cost,gap,ids[0])<0 &&
        Menu.MatchShared(ids,cost,gap,ids[0],.099,.233)<0,"应复现两组都有赤五索的歧义");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.099,.233,112,red,other)==0,"三索赤五索吃四索");
      Safety.Need(Menu.MatchSharedRed(ids.Reverse().ToArray(),cost.Reverse().ToArray(),
        gap.Reverse().ToArray(),ids[0],.099,.233,112,red,other)==1,"共有赤五组合顺序可变");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[1],.099,.233,112,red,other)<0,"不能反选较弱的目标");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.099,.190,112,red,other)<0,"共有图案不唯一");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.150,.310,112,red,other)<0,"共有图案误差过大");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.099,.233,0,red,other)<0,"手中不见红色");
      Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.099,.233,112,red,new[]{95,2})<0,"另一张也同样红");
      foreach(var weak in new[]{new[]{1,120},new[]{116,21},new[]{40,122},new[]{300,301}})
        Safety.Need(Menu.MatchSharedRed(ids,cost,gap,ids[0],.099,.233,112,weak,other)<0,"两张赤五必须都可确认");
      foreach(var wrong in new[]{"0s|2s","0s|6s","5s|3s","0p|3p","0s|5s","0s|0s"})
        Safety.Need(Menu.MatchSharedRed(new[]{wrong,ids[1]},cost,gap,wrong,.099,.233,112,red,other)<0,
          "不兼容组合 "+wrong);
    }
    static void VerifyRedChoice() {
      var names=new[]{"0s|6s","5s|6s"};
      var costs=new[]{.280,.268};
      var gaps=new[]{.084,.110};
      var ink=new[]{71,32};
      Safety.Need(Menu.Match(names,costs,gaps,names[0])<0,"普通匹配应拒绝高误差组合");
      for(int i=0;i<2;i++)
        Safety.Need(Menu.MatchFives(names,costs,gaps,names[i],ink,55)==i,"未核对出被选的五索组合");
      Safety.Need(Menu.MatchFives(new[]{names[1],names[0]},costs,gaps,names[0],new[]{32,71},55)==1,
        "不应固定赤五的位置");
      foreach(var counts in new[]{new[]{24,23},new[]{12,60},new[]{52,32}})
        Safety.Need(Menu.MatchFives(names,costs,gaps,names[0],counts,55)<0,"颜色不符或差异太小");
      Safety.Need(Menu.MatchFives(names,costs,gaps,names[0],ink,8)<0,"手牌本身缺少赤五对照");
      Safety.Need(Menu.MatchFives(names,costs,new[]{.08,.03},names[0],ink,55)<0,"两组都要能可靠区分");
      Safety.Need(Menu.MatchFives(names,new[]{.31,.26},gaps,names[0],ink,55)<0,"字形差异太大");
      Safety.Need(Menu.MatchFives(new[]{names[0],"4s|5s"},costs,gaps,names[0],ink,55)<0,"不能仅用红色判断不同的顺子");
      Safety.Need(Menu.MatchFives(names,costs,gaps,"0p|6p",ink,55)<0,"不存在的目标不能点击");
    }
    static void VerifyPacing() {
      var random=new Random(20261219);
      var draw=new Frame{eventKind="draw",type=1,remaining=5000};
      var multi=new Frame{eventKind="discard",type=2,remaining=5000,
        choices=new[]{new[]{"2p","3p"},new[]{"3p","5p"}}};
      var ready=new Frame{eventKind="draw",type=7,remaining=5000};
      var goals=Enumerable.Range(0,512).Select(i=>Player.TargetAge(draw,true,random)).ToArray();
      Safety.Need(goals.Min()>=1000 && goals.Min()<1100 && goals.Max()>1600 && goals.Max()<=1700,
        "常规动作要给点击前复核保留 300 毫秒");
      foreach(var f in new[]{multi,ready}) {
        for(int i=0;i<128;i++) {
          int goal=Player.TargetAge(f,true,random);
          Safety.Need(goal>=1000 && goal<=1300,"多步骤动作应预留复核和选择时间");
        }
        f.age=1490;f.remaining=3510;
        Safety.Need(Player.DelayBeforeFrame(f,0,false)==0,"第二步不应重复等待");
      }
      foreach(int type in new[]{0,8,9,10})
        Safety.Need(Player.TargetAge(new Frame{type=type,eventKind="draw"},true,random)==0,"过牌、和牌或流局不额外等待");
      var dealer=new Frame{eventKind="start",type=1,remaining=8000};
      Safety.Need(Player.TargetAge(dealer,true,random)==0 && Player.DelayBeforeFrame(dealer,0,false)==5300,
        "庄家起手保护被覆盖");
      Safety.Need(Player.TargetAge(draw,false,random)==0 && Player.DelayBeforeFrame(draw,0,false)==570,
        "人机出牌时间不应改变");
      draw.age=800;draw.remaining=4200;
      Safety.Need(Player.DelayBeforeFrame(draw,1500,false)==200,"已有耗时必须计入目标");
      draw.age=1350;draw.remaining=3650;
      Safety.Need(Player.DelayBeforeFrame(draw,1100,false)==0,"过了目标时间不重复等待");
      draw.age=900;draw.remaining=4100;
      Safety.Need(Player.DelayBeforeFrame(draw,1000,true)==15,"第一帧完成后应扣除悬停耗时");
      draw.age=2600;draw.remaining=1100;
      Safety.Need(Player.DelayBeforeFrame(draw,1700,true)==0,"剩余时间不足时应取消额外等待");
      for(int age=0;age<=4100;age+=25) {
        draw.age=age;
        foreach(bool second in new[]{false,true}) {
          draw.remaining=5000-age;
          int wait=Player.DelayBeforeFrame(draw,1700,second);
          Safety.Need(wait>=0 && (wait==0 || age+wait<=1700-Desktop.HoverMs),"不得把等待安排到出牌目标之后");
          draw.remaining+=20000;
          Safety.Need(Player.DelayBeforeFrame(draw,1700,second)==wait,"等待不应消耗长考时间");
        }
      }
    }
    public static int Run() {
      var mixed=new Frame{state="turn",index=11,round=1,type=2,combo=1,branch="582500"};
      var check=new Frame{state="turn",index=11,round=1,type=2,combo=1,branch="原版"};
      Safety.Need(!mixed.Same(check),"多次核对同一提示时不能切换建议来源");
      check.branch=mixed.branch;
      Safety.Need(mixed.Same(check) && mixed.Move.Contains("582500"),"混合策略的建议来源没有保留");
      VerifyPacing();
      VerifyThreeRuns();
      VerifyThreeRunImage();
      VerifyBambooInk();
      VerifySmallBambooMarks();
      VerifySingleBambooMark();
      VerifyOnlyRed();
      VerifyOnlyRedImage();
      VerifyBambooImage(false);
      VerifyBambooImage(true);
      VerifySharedRed();
      VerifyRedChoice();
      VerifyCircles();
      VerifyCharacters();
      VerifySharedChoice();
      VerifySharedMenuImage();
      var quick=new Frame{type=1,remaining=851};
      Safety.Need(Player.EnoughTime(quick,true),"单步时间校验失败");
      quick.remaining=850;
      Safety.Need(!Player.EnoughTime(quick,true),"时间不足不能点击");
      var declare=new Frame{type=7,remaining=1850};
      Safety.Need(!Player.EnoughTime(declare,true) && Player.EnoughTime(declare,false),"立直两步预留失效");
      var two=new Frame{type=2,remaining=1500,choices=new[]{new[]{"1p","2p"},new[]{"2p","4p"}}};
      Safety.Need(!Player.EnoughTime(two,true) && Player.EnoughTime(two,false),"吃牌两步预留失效");
      var ids=new[]{"1m|2m","2m|4m","4m|5m"};
      var costs=new[]{.081,.101,.104};
      var gaps=new[]{.062,16.0/704,.048};
      Safety.Need(Menu.Match(ids,costs,gaps,ids[0])==0,"三组选吃中非目标接近时应核对整组");
      Safety.Need(Menu.Match(ids,costs,gaps,ids[2])==2,"组合位置不能固定");
      Safety.Need(Menu.Match(ids,costs,gaps,ids[1])<0,"目标组合模糊时禁止点击");
      Safety.Need(Menu.Match(new[]{ids[0],ids[0],ids[2]},costs,gaps,ids[2])<0,"重复组合禁止点击");
      Safety.Need(Menu.Match(ids,costs,new[]{.062,.015,.019},ids[0])<0,"整组有歧义时禁止点击");
      Safety.Need(Menu.Match(ids,costs,new[]{.062,0,.065},ids[0])<0,"完全相同的候选应拒绝");
      Safety.Need(Menu.Match(ids,new[]{.27,.101,.104},gaps,ids[0])<0,"图案过远时禁止点击");
      var afterCall=new Frame{type=1,eventKind="meld",position=2,tile="5p",
        hand="7m 5p 1s 4s 4s 6s 7s 9s".Split(' '),choices=new[]{new[]{"1s"},new[]{"4s"}}};
      var light=new[]{776,600,0,0,0,596,731,636};
      Safety.Need(Picture.RowMatches(afterCall,light),"同种食替禁牌有多张时应允许其余合法舍牌");
      afterCall.tile="4s";
      Safety.Need(!Picture.RowMatches(afterCall,light),"不能选择禁止食替的牌");
      afterCall.tile="5p";light[5]=0;
      Safety.Need(!Picture.RowMatches(afterCall,light),"不应忽略未被禁用的暗牌");
      afterCall.choices=new[]{new[]{"5p"}};
      Safety.Need(Picture.Restricted(afterCall,"0p"),"食替禁牌应包含赤五");
      Safety.Need(!Desktop.IsLayout(new Size(1024,768)),"比例保护失败");
      var cases=0;
      var layouts=new Size[]{new Size(1280,720),new Size(1842,986),new Size(1920,1080),new Size(2560,1440),new Size(2762,1478)};
      foreach(Size size in layouts) {
        Safety.Need(Desktop.IsLayout(size),"尺寸保护失败");
        using(var bitmap=new Bitmap(size.Width,size.Height)) {
          var bg=new Picture(bitmap);
          var f=new Frame {hand=Enumerable.Repeat("1s",14).ToArray(),tile="1s",position=14,separate=true,
            type=1,legal=new int[]{1},choices=new string[0][]};
          string note;Point p;
          Safety.Need(!bg.Board(f,out note)&&!bg.Discard(f,false,out p,out note),"空白画面误判");
          using(var g=Graphics.FromImage(bitmap)){
            var h=size.Height;
            g.Clear(Color.FromArgb(35,58,72));
            g.FillRectangle(Brushes.LimeGreen,(int)(h*.013),(int)(h*.489),(int)(h*.05),(int)(h*.043));
            g.FillRectangle(Brushes.Orange,(int)(h*.053),(int)(h*.19),(int)(h*.15),(int)(h*.025));
            g.FillRectangle(Brushes.White,(int)(h*.045),(int)(h*.065),(int)(h*.055),(int)(h*.054));
            g.FillRectangle(Brushes.Cyan,bg.X(-.055),bg.Y(.37),bg.Y(.09),bg.Y(.021));
            g.FillRectangle(Brushes.White,bg.X(.50),bg.Y(.73),bg.Y(.09),bg.Y(.047));
            for(int j=0;j<14;j++)g.FillRectangle(Brushes.White,bg.X(Picture.TileX(j,14,true)-.041),
              bg.Y(.86),bg.Y(.082),bg.Y(.12));
          }
          var img=new Picture(bitmap);
          Safety.Need(img.Board(f,out note),"模拟桌面未通过 "+note);
          for(int i=1;i<=14;i++) {
            f.position=i;
            Safety.Need(img.Discard(f,false,out p,out note)&&img.WhiteAt(p.X,p.Y),"未对准手牌");
            cases++;
          }
          f.position=15;
          Safety.Need(!img.Discard(f,false,out p,out note),"舍牌越界");
          f.position=5;f.tile="7z";
          Safety.Need(!img.Discard(f,false,out p,out note),"牌值不符");
          f.eventKind="start";
          Safety.Need(img.Board(f,out note)&&img.OpeningFaces(f).Length==14,"庄家起手识别失败");
          using(var g=Graphics.FromImage(bitmap))
            g.FillRectangle(Brushes.Black,bg.X(Picture.TileX(7,14,true)-.04),bg.Y(.85),bg.Y(.08),bg.Y(.14));
          Safety.Need(!new Picture(bitmap).Board(f,out note),"庄家起手未发齐时不能操作");
          VerifyButtons(bitmap,img);
          VerifyMenu(bitmap,img);
        }
      }
      Console.WriteLine("通过 "+layouts.Length+" 种窗口尺寸、"+cases+" 个牌位、吃碰同屏、跳过、多选、三组选吃与歧义拒绝、索子色差、普通五与赤五、共有赤五、延迟与时限、空白画面与越界保护。");
      return 0;
    }
  }
}
