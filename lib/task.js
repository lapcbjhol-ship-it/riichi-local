'use strict';

const {simulate} = require('./engine');

function task({options,index,keep,progress}, send) {
  try {
    const {row,paipu} = simulate(options,index,progress ? hands => send({type:'progress',index,hands}) : null);
    send({type:'result',row,paipu:keep?paipu:undefined});
  } catch (error) {
    send({type:'error',index,message:'第 '+(index+1)+' 场异常，'+(error.message || '请核对配置')});
  }
}
module.exports = task;
