'use strict';

const M = require('@kobalab/majiang-core');
const Player = require('@kobalab/majiang-ai');
const legacy = require('@kobalab/majiang-ai/legacy');
const {config,gameSpec,MODES,IDS,BOTS} = require('./config');
const {summarize} = require('./stats');
const classes = {full:Player, call:legacy('0201'), safe:legacy('0102'), speed:legacy('0004')};

function rules(mode) {
  const options = {'場数':{hand:0,east:1,hanchan:2}[mode]};
  if (mode === 'hand') Object.assign(options, {'連荘方式':0, '延長戦方式':0});
  return M.rule(options);
}

// Mulberry32. Only the synchronous wall constructor needs a random source.
// No AI receives a reference to the resulting wall or the RNG.
function random32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function makeWall(rule,random) {
  const before = Math.random;
  try {
    Math.random = random;
    return new M.Shan(rule);
  } finally { Math.random = before; }
}

class LocalGame extends M.Game {
  constructor(c, index, progress) {
    const spec = gameSpec(c,index);
    const players = c.players.map(p=>new classes[p]());
    super(players, undefined, rules(c.mode), MODES[c.mode] + ' · ' + (index+1) + ' · ' + spec.seed);
    this.model.player = c.players.map((p,i)=>IDS[i] + ' ' + BOTS[p].name);
    this.dealer = spec.dealer;
    this.random = random32(spec.seed);
    this.single = c.mode === 'hand';
    this.progress = progress;
  }
  kaiju() { super.kaiju(this.dealer); }
  qipai() {
    if (this._paipu.log.length >= 256) throw Error('局数异常，已停止此场');
    super.qipai(makeWall(this._rule, this.random));
    this.progress?.(this._paipu.log.length);
  }
  last() {
    // The library's 一局戦 repeats draws. For 单局, count exactly one
    // deal, including an exhaustive or abortive draw, after all payouts.
    if (this.single) this.jieju();
    else super.last();
  }
}

function simulate(options, index=0, progress) {
  const c = config(options);
  const game = new LocalGame(c,index,progress);
  let paipu;
  game._callback = p=>{paipu=p;};
  game.do_sync();
  const row = summarize(c,index,paipu);
  return {row,paipu};
}

module.exports = {simulate,rules,random32,makeWall,classes};
