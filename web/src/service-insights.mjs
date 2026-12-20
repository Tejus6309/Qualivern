// Presentation helpers only; scores and recommendations remain server-owned.
export const qualificationLabels = Object.freeze({exact:'Demonstrated',transferable:'Transferable',unverified:'Not evidenced',contradicted:'Unmet'});
export const qualificationOrder = ['exact','transferable','unverified','contradicted'];
export function qualificationSummary(requirements=[]){
 return qualificationOrder.map(status=>({status,label:qualificationLabels[status],count:requirements.filter(item=>item.status===status).length}));
}
export function selectQualifications(requirements=[],filter='all'){
 return requirements.filter(item=>filter==='all'||filter==='required'&&item.priority==='required'||filter==='gaps'&&item.status!=='exact'||item.status===filter)
  .sort((a,b)=>Number(b.priority==='required')-Number(a.priority==='required')||Number(a.status==='exact')-Number(b.status==='exact'));
}
// Only highlight a passage actually present in the submitted document. Allow
// case/whitespace normalization, never a fuzzy assumption about the evidence.
export function locatePassage(text,quote){
 if(!text||!quote?.trim())return null;
 const tokens=quote.trim().split(/\s+/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 const match=new RegExp(tokens.join('\\s+'),'iu').exec(text);
 return match?{start:match.index,end:match.index+match[0].length}:null;
}
