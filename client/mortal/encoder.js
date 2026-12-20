'use strict';
// Offline WebAssembly encoder. Only typed arrays and finite scalar fields cross the boundary.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
function encoderModule(data) {
let w;
const mem=()=>w.memory.buffer, str=(p,n)=>Buffer.from(mem(),p,n).toString('utf8');
const api={
 __wbg_new_227d7c05414eb861:()=>Object.create(null),
 __wbg_stack_3b0d974bbf31e44f:(p)=>{const v=new DataView(mem());v.setUint32(p,0,true);v.setUint32(p+4,0,true)},
 __wbg_error_a6fa202b58aa1cd3:(p,n)=>{throw new Error(str(p,n).slice(0,160))},
 __wbg_new_f3c9df4f38f3f798:()=>[],
 __wbg_set_6c60b2e8ad0e9383:(obj,k,v)=>{assert.ok(Array.isArray(obj)&&k>=0&&k<10000);obj[k]=v},
 __wbg_new_4f9fafbb3909af72:()=>Object.create(null),
 __wbg_set_8ee2d34facb8466e:(obj,k,v)=>{assert.ok(Object.getPrototypeOf(obj)===null && ['mask','obs','obs_cols','obs_rows','action_space'].includes(k));obj[k]=v;return true},
 __wbg_new_from_slice_d85ad974cf8f6f35:(p,n)=>{assert.equal(n,1012*34);return new Float32Array(mem(),p,n).slice()},
 __wbg_new_from_slice_2580ff33d0d10520:(p,n)=>{assert.equal(n,46);return new Uint8Array(mem(),p,n).slice()},
 __wbg_getRandomValues_3f44b700395062e5:(p,n)=>{assert.ok(n>0 && n<=65536);crypto.randomFillSync(new Uint8Array(mem(),p,n))},
 __wbg___wbindgen_throw_81fc77679af83bc6:(p,n)=>{throw Error(str(p,n).slice(0,160))},
 __wbindgen_init_externref_table:()=>{const t=w.__wbindgen_externrefs,idx=t.grow(4);t.set(0,undefined);[undefined,null,true,false].forEach((x,k)=>t.set(idx+k,x))},
 __wbindgen_cast_0000000000000001:x=>x,
 __wbindgen_cast_0000000000000002:(p,n)=>str(p,n)
};
const m=new WebAssembly.Module(data);
for(const imp of WebAssembly.Module.imports(m))assert.ok(imp.kind==='function' && imp.module==='./mortal_wasm_bg.js'&&Object.hasOwn(api,imp.name));
w=new WebAssembly.Instance(m,{'./mortal_wasm_bg.js':api}).exports;
w.__wbindgen_start();
function take(i){const v=w.__wbindgen_externrefs.get(i);w.__externref_table_dealloc(i);return v}
class Encoder {
 constructor(me){this.id=w.reviewengine_new(me,4);assert.equal(w.reviewengine_player_id(this.id),me)}
 act(e){
  const txt=Buffer.from(JSON.stringify(e));const p=w.__wbindgen_malloc(txt.length,1);
  new Uint8Array(mem(),p,txt.length).set(txt);
  const [flag,id,err]=w.reviewengine_feed_event(this.id,p,txt.length);
  if(err)throw Error(String(take(id)).slice(0,290));
  return !!flag;
 }
 state(){
  const [i,id,err]=w.reviewengine_encode_obs(this.id);
  if(err)throw Error(String(take(id)).slice(0,290));const v=take(i);
  assert.deepEqual([v.obs_rows,v.obs_cols,v.action_space],[1012,34,46]);
  assert.ok(v.mask.every(x=>x===0||x===1)&&v.mask.some(x=>x===1));
  return v;
 }
 free(){w.__wbg_reviewengine_free(this.id,0)}
}
return Encoder;
}
module.exports={encoderModule};