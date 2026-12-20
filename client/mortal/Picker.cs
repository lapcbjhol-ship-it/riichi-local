using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace LocalModelPicker {
  sealed class Model {
    public string label {get;set;}
    public string sha {get;set;}
    public string model {get;set;}
  }
  sealed class Catalog {
    public string @default {get;set;}
    public Dictionary<string,Model> models {get;set;}
    public Dictionary<string,string> runtime {get;set;}
  }

  sealed class Picker : Form {
    static readonly string Home=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Settings=Path.Combine(Home,"strategy.txt");
    static readonly string[] Keys={"582500","mix50","298k","s42","classic"};
    static readonly string[] Info={
      "四人南的 582,500 步模型",
      "每次独立决策各有 50% 概率选中一种，关联动作沿用同一策略",
      "四人南的 298,000 步模型",
      "使用雀魂和天凤牌谱训练的四麻模型",
      "使用旧版规则引擎，无需模型文件"
    };
    static Catalog Catalog;
    readonly RadioButton[] options=new RadioButton[Keys.Length];
    readonly Label status=new Label();
    static string Current() {
      return File.Exists(Settings)?File.ReadAllText(Settings,Encoding.UTF8).Trim():Catalog.@default;
    }
    static void Verify(string name,string sha) {
      using(var stream=File.OpenRead(Path.Combine(Home,"mortal",name)))
      using(var hasher=SHA256.Create()) {
        var got=BitConverter.ToString(hasher.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
        if(got!=sha)throw new InvalidDataException("校验失败");
      }
    }
    static void SaveChoice(string id) {
      if(!Catalog.models.ContainsKey(id))throw new ArgumentException("无效策略");
      if(id!="classic") {
        var weights=Catalog.models[id].model??id;
        Verify(weights+".onnx",Catalog.models[weights].sha);
        foreach(var pair in Catalog.runtime)Verify(pair.Key,pair.Value);
      }
      // Never expose a half-written choice to a simultaneously starting client.
      string temp=Path.Combine(Home,"strategy-"+Guid.NewGuid().ToString("N")+".tmp");
      try {
        File.WriteAllText(temp,id+Environment.NewLine,new UTF8Encoding(false));
        if(File.Exists(Settings))File.Replace(temp,Settings,null);
        else File.Move(temp,Settings);
      }
      finally {if(File.Exists(temp))File.Delete(temp);}
    }
    static readonly Color Green=Color.FromArgb(16,103,81);
    static readonly Color Ink=Color.FromArgb(28,47,49);
    static readonly Color Muted=Color.FromArgb(76,97,100);
    Label TextAt(string s,int x,int y,int width,int height,float size,Color color,bool bold) {
      var label=new Label {Text=s,Location=new Point(x,y),Size=new Size(width,height),ForeColor=color,
        TextAlign=ContentAlignment.MiddleLeft,Font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular)};
      Controls.Add(label);
      return label;
    }
    Picker() {
      SuspendLayout();
      Text="切换策略 · 段位四人南助手";
      Font=new Font("Microsoft YaHei UI",10F);
      AutoScaleDimensions=new SizeF(96F,96F);AutoScaleMode=AutoScaleMode.Dpi;
      BackColor=Color.White;ForeColor=Ink;
      int bottom=97+59*Keys.Length;
      ClientSize=new Size(510,bottom+97);FormBorderStyle=FormBorderStyle.FixedDialog;
      StartPosition=FormStartPosition.CenterScreen;MaximizeBox=false;MinimizeBox=false;
      TextAt("选择出牌策略",26,18,450,36,16F,Ink,true);
      TextAt("下次启动助手时生效。当前对局不会切换，也不会自动开桌。",28,56,470,28,9.5F,Muted,false);
      string current=Current();
      for(int i=0;i<Keys.Length;i++) {
        string key=Keys[i];
        int y=96+59*i;
        var radio=new RadioButton{Text=Catalog.models[key].label,Bounds=new Rectangle(30,y,380,26),
          Font=new Font("Microsoft YaHei UI",10.5F,FontStyle.Bold),TabIndex=i,Checked=key==current};
        options[i]=radio;Controls.Add(radio);
        var desc=TextAt(Info[i],48,y+25,426,22,9F,Muted,false);
        desc.Click+=delegate{radio.Checked=true;radio.Focus();};
        if(key==current)TextAt("当前",424,y,60,26,9.5F,Green,true);
      }
      status=TextAt(Catalog.models.ContainsKey(current)?"":"当前配置无效，请重新选择。",26,bottom,460,36,9F,Color.Firebrick,false);
      var cancel=new Button{Text="取消",Location=new Point(242,bottom+44),Size=new Size(96,35),
        DialogResult=DialogResult.Cancel,FlatStyle=FlatStyle.Flat,TabIndex=Keys.Length};
      cancel.FlatAppearance.BorderColor=Color.FromArgb(206,215,215);
      var save=new Button{Text="保存选择",Location=new Point(350,bottom+44),Size=new Size(130,35),
        BackColor=Green,ForeColor=Color.White,FlatStyle=FlatStyle.Flat,TabIndex=Keys.Length+1};
      save.FlatAppearance.BorderSize=0;
      save.Click+=delegate {
        var i=Array.FindIndex(options,r=>r.Checked);
        if(i<0){status.Text="请先选择一项。";return;}
        try {SaveChoice(Keys[i]);DialogResult=DialogResult.OK;Close();}
        catch(Exception) {status.Text="保存失败。请检查写入权限、模型文件和运行库是否完整。";}
      };
      Controls.Add(cancel);Controls.Add(save);AcceptButton=save;CancelButton=cancel;
      ResumeLayout(false);
    }

    [STAThread]
    static int Main(string[] args) {
      try {
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("catalog.json"))
        using(var reader=new StreamReader(stream,Encoding.UTF8))
          Catalog=new JavaScriptSerializer().Deserialize<Catalog>(reader.ReadToEnd());
        if(args.Length==2 && args[0]=="--set") {
          SaveChoice(args[1]);
          return Current()==args[1]?0:2;
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using(var window=new Picker()) {
          if(args.Length==1 && args[0]=="--self-test") {
            int i=Array.FindIndex(window.options,r=>r.Checked);
            return i>=0&&Keys[i]==Current()?0:3;
          }
          if(args.Length!=0)return 1;
          Application.Run(window);
        }
        return 0;
      }
      catch(Exception) {
        if(args.Length==0)MessageBox.Show("无法读取策略设置。请检查助手目录及文件权限。","切换策略");
        return 2;
      }
    }
  }
}
