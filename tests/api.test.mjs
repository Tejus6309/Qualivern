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
