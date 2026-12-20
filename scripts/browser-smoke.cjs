const {spawn}=require('child_process'),fs=require('fs'),p=require('path'),assert=require('assert/strict');
// Isolated synthetic HTTP fixture. Never contacts production or any AI/auth provider.
const root=p.resolve(__dirname,'../web'),out=p.resolve(__dirname,'../out/browser-qa'),bundle=process.env.QUALIVERN_FRONTEND_DIR?p.resolve(process.env.QUALIVERN_FRONTEND_DIR):root;
fs.mkdirSync(out,{recursive:true});
const binary=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome');
const chrome=spawn(binary,['--headless=new','--disable-gpu',...(process.env.CHROME_NO_SANDBOX==='1'?['--no-sandbox']:[]),'--no-first-run','--remote-debugging-pipe','--user-data-dir='+p.join(out,'isolated-browser-'+Date.now())],{stdio:['ignore','ignore','ignore','pipe','pipe']});
chrome.on('error',error=>{console.error('Chrome startup failed:',error.message);process.exit(1);});
let serial=0,backlog='',sid,signed=true;const pending=new Map(),logs=[],requests=[];
const files={'/':['text/html',fs.readFileSync(p.join(root,'index.html'))],'/app.js':['text/javascript',fs.readFileSync(p.join(bundle,'app.js'))],'/style.css':['text/css',fs.readFileSync(p.join(root,'style.css'))],'/qualivern-hero.jpg':['image/jpeg',fs.readFileSync(p.join(root,'qualivern-hero.jpg'))]};
for(const f of fs.readdirSync(p.join(root,'public')).filter(x=>x.endsWith('.html'))){const slug=f.slice(0,-5);files[slug==='home'?'/':'/'+slug]=['text/html',fs.readFileSync(p.join(root,'public',f))];} files['/favicon.svg']=['image/svg+xml',fs.readFileSync(p.join(root,'favicon.svg'))];
for(const f of fs.readdirSync(bundle).filter(x=>x.endsWith('.js')||x.endsWith('.mjs'))) files['/'+f]=['text/javascript',fs.readFileSync(p.join(bundle,f))];const timeout=setTimeout(()=>{console.error('Browser check timed out');chrome.kill();process.exit(1)},110000);
function send(method,params={},sessionId=sid){const id=++serial;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0')})}
chrome.stdio[4].on('data',buf=>{backlog+=buf.toString('utf8');let i;while((i=backlog.indexOf('\0'))>=0){const msg=JSON.parse(backlog.slice(0,i));backlog=backlog.slice(i+1);if(msg.id){const e=pending.get(msg.id);pending.delete(msg.id);if(e)msg.error?e.reject(Error(JSON.stringify(msg.error))):e.resolve(msg.result)}else if(msg.method==='Fetch.requestPaused'){void fulfill(msg.params).catch(e=>logs.push(e.message))}else if(msg.method==='Runtime.exceptionThrown')logs.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)}});
let adviceCount=0,failWorkspace=false;
async function fulfill(event) {
 const {pathname,search}=new URL(event.request.url);
 requests.push([pathname+search,event.request.method,event.request.postData]);
 let code=200,type='application/json',body;
 if(files[pathname]){[type,body]=files[pathname];}
 else if(pathname==='/session')body=JSON.stringify({username:signed?'tejus':''});
 else if(pathname==='/workspace'){
   await sleep(80);
   if(failWorkspace){failWorkspace=false;code=503;type='text/plain';body='Temporary workspace failure';}
   else body=JSON.stringify({resumes:[{id:1,name:'Test resume'}],jobs:[{id:2,title:'Software Developer',company:'Test employer'}]});
 }
 else if(pathname==='/history')body=JSON.stringify([ '#4 | 2026-12-20 12:00:00 IST | Test resume | Software Developer (Example Studio) | 88%\nMatched: Java, Git | Missing: SQL', '#3 | 2026-12-17 12:00:00 IST | Test resume | UI Developer (Studio North) | 71%\nMatched: JavaScript | Missing: TypeScript', '#2 | 2026-12-15 12:00:00 IST | Test resume | Web Developer (Example Systems) | 64%\nMatched: JavaScript | Missing: React' ]);
 else if(pathname==='/career'){
   await sleep(80);
   if(search==='?advice'){
     adviceCount++;
     if(adviceCount===1){code=503;type='text/plain';body='Temporary archive failure';}
     else body=JSON.stringify({advice:[{id:'r1',updatedAt:new Date().toISOString(),data:{mode:'interview',resumeId:1,jobId:2,question:'Testing prior session',result:{items:[{title:'Previous practice',detail:'Review this practice.'}]}}}]});
   }else body=JSON.stringify({applications:[{id:'a1',data:{jobId:2,title:'Software Developer',company:'Test employer',stage:'Applied',resumeId:'1',notes:'Saved notes',deadline:'',followup:''}}],matches:[],ats:[{id:"ats1",updatedAt:"2026-12-20T12:00:00Z",data:{score:84,label:"Test resume",source:"pdf",assessed:100}}],profile:[{id:'p1',data:{text:'Saved professional profile'}}],versions:[]});
 }
 else if(pathname==='/career-advice'){await sleep(100);const f=new URLSearchParams(event.request.postData);body=JSON.stringify(f.get('mode')==='tailor'?{result:{edits:[{original:'Built React components.',replacement:'Developed React components.',reason:'Clarify experience'}]},original:'Built React components.'}:{result:{items:[{title:'Practice question',detail:'Describe your work.'}]}});}
 else if(['/auth-recover','/auth-reset','/auth-resend','/resume-rename','/resume-delete','/analysis-delete','/job-delete','/history-delete'].includes(pathname))body=JSON.stringify({ok:true});
 else if(pathname==='/career-export')body=JSON.stringify({identity:{username:'test'},resumes:[],jobs:[],career_records:[]});
 else {code=404;type='text/plain';body='Not found';}
 await send('Fetch.fulfillRequest',{requestId:event.requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:type},{name:'Cache-Control',value:'no-store'}],body:Buffer.from(body).toString('base64')});
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
async function until(expr){for(let i=0;i<35;i++){if(await ev(expr))return;await sleep(80)}throw Error('Missing: '+expr)}
async function viewport(w,h){await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await sleep(100)}
async function shot(name){await sleep(180);const img=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(p.join(out,name+'.png'),Buffer.from(img.data,'base64'))}
async function navigate(hash){await ev('location.hash='+JSON.stringify(hash));await sleep(170)}


(async()=>{
 const t=await send('Target.createTarget',{url:'about:blank'},null);sid=(await send('Target.attachToTarget',{targetId:t.targetId,flatten:true},null)).sessionId;
 await send('Page.enable');await send('Runtime.enable');await send('Accessibility.enable');
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.qaVitals={lcp:0,cls:0};new PerformanceObserver(l=>{for(const e of l.getEntries())qaVitals.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)qaVitals.cls+=e.value}).observe({type:'layout-shift',buffered:true});"});await send('Fetch.enable',{patterns:[{urlPattern:'https://qualivern.test/*'}]});
 await viewport(1440,900);await send('Page.navigate',{url:'https://qualivern.test/'});await until("!!document.querySelector('.product-demo')");await sleep(450);console.log('Synthetic desktop render metrics',await ev('({lcp:Math.round(qaVitals.lcp),cls:qaVitals.cls,dom:Math.round(performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd)})'));await shot('upgrade-public-desktop');await ev("document.querySelector('.site-menu-trigger').click()");await until("document.querySelector('.site-menu-trigger').getAttribute('aria-expanded')==='true'");await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await until("document.activeElement===document.querySelector('.site-menu-trigger')&&document.activeElement.getAttribute('aria-expanded')==='false'");assert(!requests.some(([path])=>path==='/session'));
 await send('Page.navigate',{url:'https://qualivern.test/demo'});await until("!!document.querySelector('.demo-result')");await sleep(400);
 assert(await ev("document.querySelector('.demo-score strong').textContent==='86%'"));
 await ev("(()=>{const el=document.querySelector('.demo-top select');el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));})()");await until("document.querySelector('.demo-score strong').textContent==='67%'");
 await ev("[...document.querySelectorAll('.demo-tabs button')].find(b=>b.textContent==='Roadmap').click()");await until("!!document.querySelector('.demo-task input')");await ev("document.querySelector('.demo-task input').click()");await until("document.querySelector('.demo-result progress').value===1");
 await ev("[...document.querySelectorAll('.demo-tabs button')].find(b=>b.textContent==='Resume edits').click()");await until("!!document.querySelector('.demo-edit')");await ev("document.querySelector('.demo-result button').click()");await until("document.querySelector('.demo-result button').textContent.includes('Undo')");assert(!requests.some(([path])=>path==='/session'||path==='/match'));
 await viewport(390,844);await shot('upgrade-demo-mobile');await viewport(1440,900);await send('Page.navigate',{url:'https://qualivern.test/'});await until("!!document.querySelector('.product-demo')");
 console.log('Guest demo tabs, sample job selection, calculated scores, learning checks and edit acceptance passed without API calls');
 
 await navigate('platform');await sleep(300);await shot('identity-platform');
 await navigate('overview');await until("document.querySelector('[data-metric=ats]')?.textContent.includes('84/100')");assert(await ev("document.querySelector('.metric-progress')?.value===84"));await shot('identity-dashboard');
 await navigate('interview');await until("!!document.querySelector('.guidance-context')");await shot('identity-interview');
 await ev("(()=>{for(const [id,value] of [['career-resume','1'],['career-job','2']]){let el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}))}})()");
 await until("document.querySelectorAll('.guidance-inputs li[data-complete=true]').length===2");await shot('identity-interview-selected');
 for(const [w,h] of [[1920,1080],[1440,900],[1024,768],[768,1024],[390,844],[375,812],[320,700]]){
   await viewport(w,h);
   for(const page of ['overview','profile','resumes','ats','analysis','jobs','comparison','tracker','gap','roadmap','interview','copilot','tailor','history','settings']){
     await navigate(page);await until("document.querySelector('#main-content')?.dataset.page==="+JSON.stringify(page));
     const layout=await ev("({width:document.documentElement.scrollWidth,viewport:innerWidth,heading:!!document.querySelector('#main-content h1')})");assert(layout.width<=w+1&&layout.heading,page+' at '+w+': '+JSON.stringify(layout));
   }
   await navigate('platform');await until("!!document.querySelector('.pathway-grid')");
   assert(await ev("document.documentElement.scrollWidth<=innerWidth+1"));
   if(w===320||w===390)await shot('identity-platform-'+w);
   await navigate('overview');await until("document.querySelector('[data-metric=ats]')?.textContent.includes('84/100')");
   if(w===320||w===390)await shot('identity-dashboard-'+w);
   console.log('All routes and public paths at '+w+'px');
 }
 for(const [w,h] of [[1920,1080],[1440,900],[1024,768],[768,1024],[390,844],[375,812],[320,700]]){
  await viewport(w,h);
  for(const slug of ['demo','ats-checker','resume-analyzer','job-match','resume-tailoring','skill-gap-analysis','interview-preparation','career-roadmap','privacy','terms','support','methodology']){
   await send('Page.navigate',{url:'https://qualivern.test/'+slug});await until("!!document.querySelector('.public-info h1')");assert(await ev("document.documentElement.scrollWidth<=innerWidth+1"),slug+' at '+w);
  }
  console.log('All public guide pages at '+w+'px');
 }
 await send('Page.navigate',{url:'https://qualivern.test/#forgot'});await until("document.querySelector('h1')?.textContent.includes('Recover')");assert(await ev("document.querySelector('#recovery-email').type==='email'"));await shot('upgrade-recovery-mobile');
 await ev("(()=>{const el=document.querySelector('#recovery-email');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'guest@example.invalid');el.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('form').requestSubmit()})()");await until("!!document.querySelector('#recovery-code')");assert(requests.some(([path])=>path==='/auth-recover'));
 await ev("(()=>{for(const [id,value] of [['recovery-code','123456'],['new-password','SamplePass123!']]){const el=document.getElementById(id);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));}document.querySelector('form').requestSubmit()})()");await until("document.body.textContent.includes('Password changed')");assert(requests.some(([path])=>path==='/auth-reset'));
 await send('Page.navigate',{url:'https://qualivern.test/#resumes'});await until("!!document.querySelector('.record-actions')");await ev("document.querySelector('.record-actions .text-link').click()");await until("!!document.querySelector('dialog[open]')");assert(await ev("document.querySelector('dialog[open] h2').textContent==='Rename resume'"));await ev("document.querySelector('dialog[open] .record-dialog-actions button').click()");await until("!document.querySelector('dialog[open]')");
 await navigate('tailor');await until("!!document.querySelector('#career-resume')&&!!document.querySelector('#career-resume option[value=\"1\"]')");
 await ev("(()=>{for(const [id,value] of [['career-resume','1'],['career-job','2']]){const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));}})()");
 await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Generate')).click()");await until("!!document.querySelector('.tailoring-edit')");
 await ev("[...document.querySelectorAll('.tailor-decisions button')].find(b=>b.textContent.includes('Reject')).click()");await until("document.querySelector('.tailor-decisions strong').textContent==='Rejected'");assert(!await ev("document.querySelector('#draft').value.includes('Developed')"));
 await ev("document.querySelector('.tailor-decisions button').click()");await ev("[...document.querySelectorAll('.tailor-decisions button')].find(b=>b.textContent.includes('Accept')).click()");await until("document.querySelector('#draft').value.includes('Developed')");
 await ev("document.querySelector('.tailor-decisions button').click()");await until("document.querySelector('#draft').value==='Built React components.'");
 await navigate('settings');await until("!!document.querySelector('#account-username')");const ax=await send('Accessibility.getFullAXTree');const unnamed=ax.nodes.filter(n=>!n.ignored&&['button','textbox','combobox','checkbox'].includes(n.role?.value)&&!n.name?.value);assert.equal(unnamed.length,0,JSON.stringify(unnamed.map(n=>n.role?.value)));
 console.log('Synthetic recovery, native deletion dialog, tailoring accept/reject/undo, settings accessible names, and keyboard menu dismissal passed.');
 await viewport(390,844);await send('Page.navigate',{url:'https://qualivern.test/'});await until("!!document.querySelector('.product-demo')");await sleep(500);console.log('Synthetic mobile render metrics',await ev('({lcp:Math.round(qaVitals.lcp),cls:qaVitals.cls,dom:Math.round(performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd)})'));await shot('upgrade-public-mobile');
 assert.equal(logs.filter(m=>!m.includes('Invalid InterceptionId')).length,0,JSON.stringify(logs));
 console.log('Synthetic browser layout and interaction checks passed.');
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{clearTimeout(timeout);chrome.stdio[3].on('error',()=>{});chrome.kill()});
