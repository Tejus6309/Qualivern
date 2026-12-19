import test from 'node:test';
import assert from 'node:assert/strict';
import {atsCategories,filterAtsChecks,atsReportText} from '../web/src/ats-report.mjs';
const checks=[
  {id:'email',group:'Contact',title:'Email',status:'pass',weight:8,earned:8,finding:'Detected',action:'Verify'},
  {id:'phone',group:'Contact',title:'Phone',status:'warning',weight:4,earned:2,finding:'Not detected',action:'Review'},
  {id:'tables',group:'Layout',title:'Tables',status:'unknown',weight:6,earned:0,finding:'Unavailable',action:'Upload original'},
  {id:'selectable',group:'Parsing',title:'Text',status:'fail',weight:20,earned:0,finding:'Not found',action:'Export text'},
];
test('ATS categories preserve assessed weight and unknown coverage',()=>{
  assert.deepEqual(atsCategories(checks),[
    {group:'Contact',total:12,assessed:12,earned:10},
    {group:'Layout',total:6,assessed:0,earned:0},
    {group:'Parsing',total:20,assessed:20,earned:0}]);
});
test('ATS findings prioritize real issues and do not mutate report',()=>{
  assert.deepEqual(filterAtsChecks(checks).map(x=>x.id),['selectable','phone','tables','email']);
  assert.deepEqual(filterAtsChecks(checks,'attention').map(x=>x.id),['selectable','phone']);
  assert.deepEqual(filterAtsChecks(checks,'unknown').map(x=>x.id),['tables']);
  assert.equal(checks[0].id,'email');
});
test('ATS export labels unknown criteria and omits resume preview',()=>{
  const text=atsReportText({label:'Test',source:'pdf',score:31,assessed:32,total:100,earned:10,caveat:'Not an employer ATS',checks,preview:'PRIVATE RESUME CONTENT'});
  assert.match(text,/Coverage: 32\/100/);
  assert.match(text,/Not checked \(not assessed\)/);
  assert.ok(!text.includes('PRIVATE RESUME CONTENT'));
});
