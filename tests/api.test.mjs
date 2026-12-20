import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apiRequest} from '../web/src/api.mjs';

test('network and server failures preserve useful recovery messages',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('offline')});
  await assert.rejects(apiRequest('/workspace'),/connection/);
  await assert.rejects(apiRequest('/jobs',new URLSearchParams()),/confirm the result/);
  assert.equal(fetch.mock.callCount(),2);
  fetch.mock.mockImplementation(async()=>new Response('<html>proxy failure</html>',{headers:{'Content-Type':'text/html'}}));
  await assert.rejects(apiRequest('/history'),/Unexpected server response/);
  fetch.mock.mockImplementation(async()=>new Response('{',{headers:{'Content-Type':'application/json'}}));
  await assert.rejects(apiRequest('/session'),/Incomplete server response/);
});

test('only protected 401 responses expire the current session',async t=>{
  const original=globalThis.window;
  globalThis.window=new EventTarget();
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original});
  let ended=0;
  window.addEventListener('session-ended',()=>ended++);
  t.mock.method(globalThis,'fetch',async()=>new Response('Unauthorized',{status:401}));
  await assert.rejects(apiRequest('/login',new URLSearchParams()),/Unauthorized/);
  assert.equal(ended,0);
  await assert.rejects(apiRequest('/workspace'),/Unauthorized/);
  assert.equal(ended,1);
});

test('concurrent GETs deduplicate without caching completed private responses',async t=>{
  let release;
  const gate=new Promise(resolve=>release=resolve);
  const fetch=t.mock.method(globalThis,'fetch',async()=>{await gate;return new Response('{"resumes":[],"jobs":[]}',{headers:{'Content-Type':'application/json'}})});
  const a=apiRequest('/workspace'),b=apiRequest('/workspace');
  release();
  assert.deepEqual(await a,await b);
  assert.equal(fetch.mock.callCount(),1);
  await apiRequest('/workspace');
  assert.equal(fetch.mock.callCount(),2);
});
test('cancellation reports uncertain server outcome rather than pretending to cancel analysis',async t=>{
  t.mock.method(globalThis,'fetch',async(path,{signal})=>new Promise((resolve,reject)=>{if(signal.aborted)reject(new TypeError('cancelled'));else signal.addEventListener('abort',()=>reject(new TypeError('cancelled')),{once:true});}));
  const controller=new AbortController();
  const pending=apiRequest('/match',new URLSearchParams(),{signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,/server may still finish/);
});
