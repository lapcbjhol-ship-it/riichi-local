using System;
using System.Diagnostics;
using System.Threading;

namespace Practice {
  sealed class Halt : Exception { public Halt(string message) : base(message) {} }
  static class Safety {
    public static void Need(bool ok, string why) { if (!ok) throw new Halt(why); }
    public static volatile bool Stop;
    public static void Check() { Need(!Stop, "已按停止键"); }
    public static void Pause(int ms) {
      // Windows may round a short sleep up by a scheduler tick. Measure the
      // whole interval so that those rounding errors do not accumulate.
      var timer=Stopwatch.StartNew();
      while(true) {
        Check();
        int remaining=ms-(int)timer.ElapsedMilliseconds;
        if(remaining<=0)return;
        Thread.Sleep(Math.Min(remaining,20));
      }
    }
  }
}
