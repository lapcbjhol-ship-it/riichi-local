'use strict';

// Extract only the tile, seat and rule fields needed for a local table
// check. Never put login bodies, names, identifiers or raw log data in output.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const DEFAULT_HOME = path.join(os.homedir(), 'Downloads', 'mahjong-helper-v0.2.8-win64-x64');
const LOG_PATTERN = /^gamedata-\d{8}-\d{6}\.log$/;
const MAX_LINE = 1024 * 1024;
function source(home = process.env.MAHJONG_HELPER_HOME || DEFAULT_HOME) {
  const dir = path.join(home, 'log');
  const ids = JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8').replace(/^\uFEFF/, '')).majsoul_account_ids;
  if (!Array.isArray(ids) || !ids.length) throw Error('missing local seat configuration');
  return {
    dir, ids: new Set(ids),
    files() {
      return fs.readdirSync(dir, {withFileTypes:true})
        .filter(f => f.isFile() && LOG_PATTERN.test(f.name))
        .map(f => path.join(dir, f.name)).sort();
    }
  };
}

function requireThat(ok, reason) { if (!ok) throw Error(reason); }
function tile(t) {
  requireThat(typeof t === 'string' && /^(?:[0-9][mps]|[1-7]z)$/.test(t), 'invalid tile');
  return t;
}
function seat(n) {
  requireThat(Number.isInteger(n) && n >= 0 && n < 4, 'invalid seat');
  return n;
}
function isScores(a,n=4) {
  return Array.isArray(a) && a.length===n &&
    a.every(n=>Number.isSafeInteger(n) && Math.abs(n)<1000000);
}
// Settlement messages also contain entire concealed hands. Keep only the
// scores and revealed tenpai flags. None of this goes to the AI.
function settlement(a,at,n=4) {
  const winners=Array.isArray(a.hules)?a.hules.map(w=>seat(w.seat)):[];
  const result=winners.length?'win':a.gameend!==undefined?'draw':'abort';
  const e={kind:'end',result,winners,at};
  if (a.gameend === true) e.final=true;
  if (result==='win' && isScores(a.scores,n)) e.scores=a.scores.slice();
  if (result==='draw') {
    const draw=Array.isArray(a.scores)&&a.scores.length===1?a.scores[0]:null;
    if (isScores(draw?.old_scores,n) && isScores(draw.delta_scores,n))
      e.scores=draw.old_scores.map((n,i)=>n+draw.delta_scores[i]);
    if (Array.isArray(a.players) && a.players.length===n &&
        a.players.every(p=>typeof p?.tingpai==='boolean'))
      e.tenpai=a.players.map(p=>p.tingpai);
    // A draw with identical tenpai flags transfers no noten penalty.
    // The client represents all zero deltas as an empty array.
    if (isScores(draw?.old_scores,n) && Array.isArray(draw.delta_scores) && !draw.delta_scores.length &&
        e.tenpai && e.tenpai.every(v=>v===e.tenpai[0]) && !a.liujumanguan)
      e.scores=draw.old_scores.slice();
  }
  return e;
}
function inspectTable(obj, ids) {
  const c = obj.game_config || {}, mode = c.mode || {};
  const rule = mode.detail_rule || {};
  const seats = obj.seat_list, players = obj.players || [];
  requireThat(Array.isArray(seats), 'invalid seat list');
  const seated = seats.filter(id => ids.has(id));
  const me = seated.length === 1 ? seats.indexOf(seated[0]) : -1;
  // The "人机" button creates an AI single hand. A standard hanchan
  // instead has three explicit robot records, each tied to a seat.
  const robots = obj.robots;
  const hanchan = mode.mode === 2 && Array.isArray(robots) && robots.length===3 &&
    new Set(robots.map(r=>r?.account_id)).size===3 &&
    robots.every(r=>r && r.account_id!==seats[me] && seats.includes(r.account_id)) &&
    Number.isInteger(c.meta?.room_id) && c.meta.room_id>0 &&
    rule.init_point===25000 && rule.fandian===30000 && rule.can_jifei===true && rule.shiduan===1;
  const practice = seats.length === 4 && me !== -1 && c.category === 1 &&
    mode.ai === true && (mode.mode === 3 || hanchan) && players.length === 1 &&
    players[0].account_id === seats[me] && new Set(seats).size === 4 &&
    seats.every((x, i) => i === me || (Number.isInteger(x) && x > 0 && x < 1000)) &&
    rule.dora_count === 3 && !c.meta?.mode_id && !c.meta?.contest_uid &&
    !Object.entries(rule).some(([k,v]) => k.endsWith('_mode') && v);
  // Ranked records normally have a zero-filled detail_rule. The match
  // category AND the four-seat south format must be independently present.
  // Only the yes/no result survives. No participant identifiers are exported.
  const ranked4 = c.category===2 && (mode.mode===1||mode.mode===2) && mode.ai===false && !mode.extendinfo &&
    Number.isSafeInteger(c.meta?.mode_id) && c.meta.mode_id>0 && !c.meta.room_id && !c.meta.contest_uid &&
    seats.length===4 && me>=0 && new Set(seats).size===4 &&
    seats.every(id=>Number.isSafeInteger(id) && id>=1000) &&
    Array.isArray(robots) && robots.length===0 && Array.isArray(players) && players.length===4 &&
    new Set(players.map(p=>p?.account_id)).size===4 && players.every(p=>seats.includes(p?.account_id)) &&
    !Object.entries(rule).some(([k,v])=>k.endsWith('_mode') && v) &&
    [0,25000].includes(rule.init_point) && [0,30000].includes(rule.fandian) &&
    [0,3].includes(rule.dora_count) && [0,5].includes(rule.time_fixed) && [0,20].includes(rule.time_add);
  const rankedSouth=ranked4 && mode.mode===2;
  const silverEast=ranked4 && mode.mode===1 && c.meta.mode_id===5;
  return {kind:'table', me, count:seats.length, practice, rankedSouth, silverEast, silverSouth:rankedSouth && c.meta.mode_id===6, fresh:obj.is_game_start === false,
    format:mode.mode===2?'hanchan':mode.mode===1?'east':mode.mode===3?'hand':'other',
    trainingClock:rule.time_fixed===300 && rule.time_add===0};
}

function readOperations(op) {
  if (!op) return null;
  requireThat(Array.isArray(op.operation_list) && op.operation_list.length <= 16, 'invalid operation list');
  return {
    seat:seat(op.seat), fixed:Number(op.time_fixed), extra:Number(op.time_add),
    list:op.operation_list.map(o => {
      requireThat(Number.isInteger(o.type) && o.type >= 1 && o.type <= 11, 'unknown operation');
      return {type:o.type, combos:(o.combination || []).map(x => x.split('|').map(tile))};
    })
  };
}

// The three-player reader is opt-in. Its table has none of the four-player
// permissions, including when a different room appears in the same file.
function inspectSanma(obj,ids) {
  const c=obj.game_config||{},mode=c.mode||{},rule=mode.detail_rule||{},meta=c.meta||{};
  const seats=obj.seat_list,players=obj.players;
  requireThat(Array.isArray(seats),'invalid seat list');
  const mine=seats.filter(x=>ids.has(x)),me=mine.length===1?seats.indexOf(mine[0]):-1;
  const standard=c.category===2 && mode.ai===false && !mode.extendinfo &&
    !meta.room_id && !meta.contest_uid && seats.length===3 && me>=0 &&
    new Set(seats).size===3 && seats.every(n=>Number.isSafeInteger(n)&&n>=1000) &&
    Array.isArray(obj.robots) && !obj.robots.length &&
    Array.isArray(players) && players.length===3 &&
    new Set(players.map(p=>p?.account_id)).size===3 && players.every(p=>seats.includes(p?.account_id)) &&
    !Object.entries(rule).some(([k,v])=>k.endsWith('_mode')&&v) &&
    [0,35000].includes(rule.init_point) && [0,40000].includes(rule.fandian) &&
    [0,2].includes(rule.dora_count) && [0,5].includes(rule.time_fixed) && [0,20].includes(rule.time_add);
  return {kind:'table',me,count:seats.length,fresh:obj.is_game_start===false,
    format:mode.mode===12?'sanma':mode.mode===11?'sanma-east':'other',
    silverSanma:standard && mode.mode===12 && meta.mode_id===20};
}

function event(line, ids, n=4) {
  requireThat(n===4||n===3,'invalid reader');
  if (!line.trim() || line.includes('access_token') || line.includes('refresh_token')) return null;
  requireThat(line.length <= MAX_LINE, 'oversize record');
  const row = JSON.parse(line.replace(/^\uFEFF/, ''));
  if (row.level !== 'INFO' || typeof row.message !== 'string' || !row.message.startsWith('{')) return null;
  const a = JSON.parse(row.message), at = Date.parse(row.time);
  if ('seat_list' in a) return {...(n===3?inspectSanma(a,ids):inspectTable(a, ids)),at};
  if ('sync_game_actions' in a) return {kind:'sync', at};
  if ('hules' in a || 'gameend' in a || 'allplayertiles' in a) return settlement(a,at,n);
  if ('account_id' in a || 'ready_id_list' in a || 'failed' in a || 'friends' in a) return null;
  const op = readOperations(a.operation), doras = (a.doras || []).map(tile);
  if ('ju' in a && Array.isArray(a.scores) && Array.isArray(a.tiles)) {
    requireThat(isScores(a.scores,n) && Number.isSafeInteger(a.ben) && a.ben>=0 &&
      Number.isSafeInteger(a.liqibang) && a.liqibang>=0,'invalid opening scores');
    return {kind:'start', at, op, doras, tiles:a.tiles.map(tile), scores:a.scores,
      wind:a.chang, dealer:a.ju, honba:a.ben, sticks:a.liqibang, left:a.left_tile_count};
  }
  if (!('seat' in a)) return null;
  const base = {at, op, seat:seat(a.seat), doras};
  if ('is_liqi' in a) return {...base, kind:'discard', tile:tile(a.tile), riichi:!!(a.is_liqi || a.is_wliqi), tsumogiri:!!a.moqie};
  if ('left_tile_count' in a) return {...base, kind:'draw', tile:a.tile ? tile(a.tile) : null, left:a.left_tile_count};
  if ('froms' in a) return {...base, kind:'meld', tiles:a.tiles.map(tile), froms:a.froms.map(seat), type:a.type};
  if (typeof a.tiles === 'string') return {...base, kind:'kan', tile:tile(a.tiles), type:a.type};
  if (n===3 && typeof a.moqie==='boolean' && a.tile_state===0 && Array.isArray(a.tingpais) &&
      Array.isArray(a.doras) && 'zhenting' in a && !('tile' in a) && !('tiles' in a) && !('type' in a))
    return {...base,kind:'kita',tile:'4z',tsumogiri:a.moqie};
  return {...base, kind:'unknown'};
}

function* decodeRecords(text, ids, n=4) {
  for (const line of text.split(/\r?\n/)) {
    try {
      const e = event(line, ids, n);
      if (e) yield e;
    } catch { yield {kind:'broken'}; }
  }
}
function* records(file, ids, n=4) {
  yield* decodeRecords(fs.readFileSync(file,'utf8'),ids,n);
}
module.exports = {source, inspectTable, event, records, decodeRecords, seat, tile, requireThat, MAX_LINE};
