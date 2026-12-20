export function localDate(date=new Date()){
 const format=n=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+format(date.getMonth()+1)+'-'+format(date.getDate());
}
export function applicationReminders(application,today=localDate()){
 if(['Rejected','Withdrawn','Offer Received'].includes(application.stage))return [];
 const reminders=[];
 for(const [key,label] of [['deadline','Deadline'],['followup','Follow-up']]){
  const date=application[key];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))continue;
  const days=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
  if(!Number.isFinite(days)||days>7)continue;
  reminders.push({key,label:days<0?label+' overdue':days===0?label+' today':label+' in '+days+(days===1?' day':' days'),date,days});
 }
 return reminders.sort((a,b)=>a.days-b.days);
}
export function nextCareerAction(workspace,history,records,today=localDate()){
 if(!workspace?.resumes?.length)return null;
 if(!workspace.jobs.length)return {page:'jobs',title:'Import an opportunity',detail:'Use a listing URL or paste the job requirements.'};
 if(history===null||records===null)return null;
 const urgent=(records.applications||[]).flatMap(({data})=>applicationReminders(data,today).filter(r=>r.days<=0).map(r=>({...r,application:data}))).sort((a,b)=>a.days-b.days)[0];
 if(urgent)return {page:'tracker',title:urgent.label+': '+urgent.application.title,detail:'Review this application and its saved dates or update the next follow-up.'};
 if(!history.length)return {page:'analysis',title:'Compare your qualifications',detail:'Use a saved resume and job to get your first compatibility report.'};
 if(records.matches?.[0]?.data?.matches?.some(m=>m.intelligence?.requirements?.some(r=>r.priority==='required'&&r.status!=='exact')))return {page:'gap',title:'Address key requirements',detail:'Review the mandatory qualification gaps in your latest report.'};
 if(!records.applications?.length)return {page:'tracker',title:'Track your next application',detail:'Organize opportunities and follow-up dates in your tracker.'};
 if(records.applications.some(a=>a.data.stage==='Interview Scheduled'))return {page:'interview',title:'Prepare for your interview',detail:'Practice questions grounded in the selected job and your experience.'};
 return {page:'tracker',title:'Review your applications',detail:'Keep opportunity stages, notes and follow-up dates current.'};
}
