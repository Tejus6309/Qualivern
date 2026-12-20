import test from 'node:test';
import assert from 'node:assert/strict';
import {applicationReminders,nextCareerAction} from '../web/src/career-journey.mjs';
test('application reminders distinguish overdue, today and upcoming dates',()=>{
 assert.deepEqual(applicationReminders({stage:'Applied',followup:'2026-12-20',deadline:'2026-12-22'},'2026-12-20').map(r=>[r.label,r.days]),[['Follow-up today',0],['Deadline in 2 days',2]]);
 assert.equal(applicationReminders({stage:'Rejected',followup:'2026-12-01'},'2026-12-20').length,0);
 assert.equal(applicationReminders({stage:'Applied',followup:'2026-12-19'},'2026-12-20')[0].days,-1);
});
test('next action depends on actual records, not generic progress',()=>{
 const workspace={resumes:[{id:1}],jobs:[{id:2}]};
 assert.equal(nextCareerAction({resumes:[],jobs:[]},[],{}),null);
 assert.equal(nextCareerAction({...workspace,jobs:[]},null,null).page,'jobs');
 assert.equal(nextCareerAction(workspace,null,null),null);
 assert.equal(nextCareerAction(workspace,[],{applications:[],matches:[]}).page,'analysis');
 assert.equal(nextCareerAction(workspace,['history'],{applications:[{data:{title:'Engineer',stage:'Applied',followup:'2026-12-19'}}],matches:[]},'2026-12-20').title,'Follow-up overdue: Engineer');
});
