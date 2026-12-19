/** Report presentation helpers. Backend remains the authority for the readiness score. */
export const atsStatus = Object.freeze({pass:'Passed',warning:'Review',fail:'Issue',unknown:'Not checked'});
const order = ['fail','warning','unknown','pass'];
export function filterAtsChecks(checks, filter='all') {
  return checks.filter(c=>filter==='all'||filter==='attention'&&['warning','fail'].includes(c.status)||filter==='unknown'&&c.status==='unknown')
    .sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||b.weight-a.weight);
}
export function atsCategories(checks) {
  return [...new Set(checks.map(c=>c.group))].map(group=>{
    const rows=checks.filter(c=>c.group===group);
    return {group,total:rows.reduce((s,c)=>s+c.weight,0),
      assessed:rows.filter(c=>c.status!=='unknown').reduce((s,c)=>s+c.weight,0),
      earned:rows.reduce((s,c)=>s+c.earned,0)};
  });
}
export function atsReportText(report) {
  return ['ATS readiness report',report.label,'Source: '+report.source.toUpperCase(),
    'Estimate: '+(report.score??'N/A')+'/100','Coverage: '+report.assessed+'/'+report.total,
    'Earned: '+report.earned+'/'+report.assessed,report.caveat,
    ...(report.fonts?.length?['Observed fonts: '+report.fonts.join(', ')]:[]),'',
    ...filterAtsChecks(report.checks).flatMap(c=>[
      c.title+' — '+atsStatus[c.status]+' ('+(c.status==='unknown'?'not assessed':c.earned+'/'+c.weight)+')',
      c.finding,'Recommendation: '+c.action,''])].join('\n');
}
