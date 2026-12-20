'use strict';

const {randomBytes,createHash}=require('node:crypto');
const {requireThat:check}=require('../../lib/input');
const catalog=require('./catalog.json');

// A fresh seed belongs to one table. Address each coin flip by its position,
// so a poll, a skipped prompt, a rejoin or an audit cannot shift later flips.
function mixedStrategy(model,seed=randomBytes(16).toString('hex')) {
  check(model?.id===catalog.models.mix50.model && typeof model.choose==='function','混合策略缺少 582500');
  check(typeof seed==='string' && /^[0-9a-f]{32}$/.test(seed),'混合策略随机种子无效');
  return Object.freeze({
    id:'mix50',label:catalog.models.mix50.label,seed,model,
    select(start,me,index) {
      const slot=[start.at,start.wind,start.dealer,start.honba,me,index];
      const bit=createHash('sha256').update(seed).update(JSON.stringify(slot)).digest()[0]&1;
      return bit?model:'ranked';
    }
  });
}
module.exports={mixedStrategy};
