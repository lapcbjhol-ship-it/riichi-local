'use strict';

const MODES = {hand:'单局', east:'东风', hanchan:'半庄'};
const BOTS = {
  full: {name:'综合攻守', source:'1.3.0', text:'综合评估和牌收益、牌效和危险度，能鸣牌、立直和防守。'},
  call: {name:'副露进攻', source:'0201', text:'考虑役种和向听数，能提速时吃碰，也会应对立直。'},
  safe: {name:'门清防守', source:'0102', text:'坚持门清。对手立直后依据向听数选择进攻或退守。'},
  speed: {name:'门清牌效', source:'0004', text:'坚持门清，优先向听数和可见信息推算的有效牌枚数。'}
};
const IDS = ['A','B','C','D'];
const WINDS = '东南西北';
const DEMO = {mode:'east', seed:2026, games:1, players:Object.keys(BOTS), paired:false};
const MAX_GAMES = 10000;
function int(value, min, max, title) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw Error(title + '应为 ' + min + ' 到 ' + max + ' 的整数');
  return value;
}
function config(o={}) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error('无效的配置');
  const {mode, seed, games, players, paired} = {...DEMO,...o};
  if (typeof mode !== 'string' || !Object.hasOwn(MODES, mode)) throw Error('赛制须为 hand、east 或 hanchan');
  if (!Array.isArray(players) || players.length !== 4 ||
      !players.every(p => typeof p === 'string' && Object.hasOwn(BOTS,p)))
    throw Error('需要四个策略，可选 ' + Object.keys(BOTS).join(' / '));
  if (typeof paired !== 'boolean') throw Error('同牌轮换须为开关值');
  int(seed,0,0xffffffff,'种子');
  int(games,1,MAX_GAMES,'场数');
  return {mode,seed,games,players:[...players],paired};
}
function gameSpec(c,index) {
  int(index,0,c.games-1,'场次索引');
  const seed = (c.seed + (c.paired ? Math.floor(index / 4) : index)) >>> 0;
  return {seed, dealer:index % 4};
}
function seatId(dealer,jushu,l) { return (dealer + jushu + l) % 4; }
function round(q) { return WINDS[q.zhuangfeng] + '一二三四'[q.jushu] + '局'; }

module.exports = {MODES,BOTS,IDS,WINDS,DEMO,MAX_GAMES,config,gameSpec,int,seatId,round};
