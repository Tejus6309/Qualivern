import test from 'node:test';
import assert from 'node:assert/strict';
import {qualificationSummary,selectQualifications,locatePassage} from '../web/src/service-insights.mjs';

const requirements=[{label:'React',status:'exact',priority:'required'},{label:'SQL',status:'unverified',priority:'required'},{label:'Git',status:'transferable',priority:'preferred'},{label:'Degree',status:'contradicted',priority:'required'}];

test('qualification distribution counts the actual evidence records without changing the server score',()=>{
 assert.deepEqual(qualificationSummary(requirements).map(x=>x.count),[1,1,1,1]);
 assert.deepEqual(qualificationSummary([]).map(x=>x.count),[0,0,0,0]);
});
test('qualification ledger filters required and weak evidence without mutating input',()=>{
 assert.deepEqual(selectQualifications(requirements,'required').map(x=>x.label),['SQL','Degree','React']);
 assert.deepEqual(selectQualifications(requirements,'gaps').map(x=>x.label),['SQL','Degree','Git']);
 assert.deepEqual(selectQualifications(requirements,'exact').map(x=>x.label),['React']);
 assert.equal(requirements[0].label,'React');
});
test('source location handles literal punctuation and extracted whitespace, never invents a missing passage',()=>{
 const text='Projects\nBuilt   React (v18) + C++ components.\nEducation';
 const match=locatePassage(text,'built React (v18) + C++ components.');
 assert.equal(text.slice(match.start,match.end),'Built   React (v18) + C++ components.');
 assert.equal(locatePassage(text,'Built React with TypeScript'),null);
 assert.equal(locatePassage(text,''),null);
});
