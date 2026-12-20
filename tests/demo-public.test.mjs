import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleResume,demoJobs,demoAlignment,demoReadiness} from '../web/src/demo-data.mjs';
import {publicPages,publicRouteSlugs,publicToolSlugs} from '../web/src/public-pages.mjs';
import {readSiteRoute} from '../web/src/site-routes.mjs';
test('the demo uses explicitly fictional example data and weighted qualification scores',()=>{
  assert.equal(sampleResume.name,'Tejus Pathania');
  assert.equal(sampleResume.text.split('\n')[0],sampleResume.name);
  assert.match(sampleResume.text,/tejus@example\.invalid/);
  assert.equal(demoJobs.length,2);
  assert.deepEqual(demoJobs.map(job=>demoAlignment(job).score),[86,67]);
  for(const job of demoJobs){
    for(const [name,priority,status,evidence] of job.requirements)if(status==='exact')assert.ok(sampleResume.text.includes(evidence),name);
    assert.ok(demoAlignment(job).gaps.length>0);
  }
});
test('demo text checks distinguish missing evidence and assess only the sample',()=>{
 assert.equal(demoReadiness().score,80);
 assert.equal(demoReadiness('').score,0);
});
test('all tool pages and trust pages have indexable unique content and defined routes',()=>{
 assert.equal(publicToolSlugs.length,7);
 assert.equal(new Set(publicRouteSlugs.map(slug=>publicPages[slug].title)).size,publicRouteSlugs.length);
 for(const slug of ['demo',...publicRouteSlugs])assert.equal(readSiteRoute('/'+slug,'',[]),slug);
 assert.equal(readSiteRoute('/private','',[]),'not-found');
 for(const mode of ['forgot','reset','verify'])assert.equal(readSiteRoute('/','#'+mode,[]),mode);
});
