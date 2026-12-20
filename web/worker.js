'use strict';
const task = require('../lib/task');
const {explain}=require('../lib/explain');
self.onmessage = e=>{
  if (e.data.type!=='explain') return task(e.data,data=>self.postMessage(data));
  try {self.postMessage(explain(e.data.view));}
  catch {self.postMessage({selected:null,detail:[]});}
};
