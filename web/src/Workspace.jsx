import { useEffect, useRef, useState } from 'react';

import { SiteNavigation } from './SiteNavigation.jsx';
import { serviceGroups, workspaceTitles as titles } from './navigation.mjs';
import { needsWorkspaceData, initialCareerRecordKind } from './workspace-loading.mjs';

import { detectCandidateName, detectJobDetails } from './document-details.mjs';
import { displayScore, parseHistory, scoreTone, summarize } from './analytics.mjs';
import { atsStatus, filterAtsChecks, atsCategories, atsReportText } from './ats-report.mjs';

import { Icon, Button, Notice, LinkButton } from './Controls.jsx';
import {RecordActions,DataExport} from './RecordActions.jsx';
import TailorEdit from './TailorEdit.jsx';
import {applicationReminders,nextCareerAction} from './career-journey.mjs';
import {EvidenceLedger,GuidanceItems,DiagnosticFindings} from './ServiceViews.jsx';
import {locatePassage} from './service-insights.mjs';
function activePage() {
  const hash = window.location.hash.slice(1);
  return hash === 'workspace' ? 'analysis' : titles[hash] ? hash : 'overview';
}
function go(page) { window.location.hash = page; }
const scoreValue = match => match.progress >= 0 && Number.isFinite(match.progress) ? match.progress : null;
const skillList = values => Array.isArray(values) ? values : [];

function Empty({ icon = 'document', title, children, action }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} size={26}/></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}
function Section({ title, subtitle, action, children, className = '' }) {
  return <section className={'service-section ' + className}>
    {title && <header className="card-head"><div className="card-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</header>}
    {children}
  </section>;
}
function PageHeading({ title, children, action }) {
  const page=activePage();
  const group=serviceGroups.find(item=>item.items.some(tool=>tool.page===page));
  const tool=group?.items.find(item=>item.page===page);
  return <header className="page-heading">
    <div>
      {group&&<div className="page-category"><span><Icon name={tool.icon} size={16}/></span>{group.label}</div>}
      <h1>{title}</h1><p>{children}</p>
    </div>
    {action && <div className="heading-actions">{action}</div>}
  </header>;
}
function LoadingStatus({ children }) {
  return <p className="loading-status" role="status"><span className="spinner" aria-hidden="true"/>{children}</p>;
}

function GuidanceContext({ workspace, resumeId, jobId }) {
  const resume=workspace?.resumes.find(item=>String(item.id)===resumeId);
  const job=workspace?.jobs.find(item=>String(item.id)===jobId);
  return <div className="guidance-context">
    <div className="guidance-context-title">
      <span className="guidance-symbol"><Icon name="spark" size={29}/></span>
      <div><h3>{resume&&job?'Your context is ready':'Make it specific to you'}</h3><p>{resume&&job?'Generate guidance using the selected documents.':'Choose a resume and a real opportunity to get personalized guidance.'}</p></div>
    </div>
    <ol className="guidance-inputs">
      <li data-complete={Boolean(resume)}><span className="guidance-step-icon"><Icon name={resume?'check':'document'} size={19}/></span><div><small>Resume</small><strong>{resume?.name||'Choose a saved resume'}</strong></div><span className="guidance-step-state">{resume?'Selected':'Required'}</span></li>
      <li data-complete={Boolean(job)}><span className="guidance-step-icon"><Icon name={job?'check':'briefcase'} size={19}/></span><div><small>Opportunity</small><strong>{job?job.title+' · '+job.company:'Choose a saved job'}</strong></div><span className="guidance-step-state">{job?'Selected':'Required'}</span></li>
    </ol>
  </div>;
}

function Shell({ username, page, onLogout, signingOut, children }) {
  const [panel,setPanel]=useState(null);
  const category=serviceGroups.find(group=>group.items.some(tool=>tool.page===page))?.id||'workspace';
  return <div className="shell service-shell">
    <a href="#main-content" className="skip-link" onClick={event=>{event.preventDefault();document.getElementById('main-content')?.focus();}}>Skip to content</a>
    <SiteNavigation username={username} workspace route={page} Icon={Icon} panel={panel} setPanel={setPanel} onLogout={onLogout} signingOut={signingOut}/>
    <main className="main-content" id="main-content" tabIndex={-1} data-page={page} data-category={category} inert={!!panel}>{children}</main>
  </div>;
}

function Score({ value, large = false }) {
  const tone = scoreTone(value);
  const amount = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return <div className={'score-display ' + tone + (large ? ' large' : '')} role="img" aria-label={value === null ? 'Match score not available' : displayScore(value, 2) + ' match score'}>
    <div className="score-line"><strong>{value === null ? 'N/A' : displayScore(value, large ? 2 : 0)}</strong><span>Match score</span></div>
    <svg className="score-segments" viewBox="0 0 320 26" preserveAspectRatio="none" aria-hidden="true">{Array.from({length: 32}, (_, i) => <g key={i}><rect x={i*10} y="0" width="7.6" height="26" rx="1" className="segment-track"/><rect x={i*10} y="0" width={7.6*Math.max(0,Math.min(1,amount*.32-i))} height="26" rx="1" className="segment-fill"/></g>)}</svg>
    <div className="score-scale" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
  </div>;
}
function ScoreBadge({ value, exact = false }) {
  return <span className={'score-badge ' + scoreTone(value)}>{displayScore(value, exact ? 2 : 0)}</span>;
}
function Progress({ value, label = 'Match score' }) {
  return <progress className={'progress ' + scoreTone(value)} aria-label={value === null ? label + ' unavailable' : label} max={100} value={value ?? 0}/>;
}
function DocumentPreview({ text, label = 'Extracted resume text', passage, inspectionRef, onReturn }) {
  const [zoom, setZoom] = useState(100);
  const markRef=useRef(null), documentRef=useRef(null), match=locatePassage(text,passage?.quote);
  useEffect(()=>{if(!passage)return;if(markRef.current&&documentRef.current){documentRef.current.scrollTop+=markRef.current.getBoundingClientRect().top-documentRef.current.getBoundingClientRect().top-24;}},[passage]);
  return <div className="preview-workspace" ref={inspectionRef}><div className="preview-toolbar"><span><Icon name="document" size={16}/> Extracted text</span><div className="zoom-controls" role="group" aria-label="Document zoom"><button type="button" className="icon-btn" aria-label="Zoom out" disabled={zoom<=80} onClick={()=>setZoom(v=>v-20)}><Icon name="minus" size={16}/></button><button type="button" className="zoom-value" aria-label="Reset zoom" onClick={()=>setZoom(100)}>{zoom}%</button><button type="button" className="icon-btn" aria-label="Zoom in" disabled={zoom>=160} onClick={()=>setZoom(v=>v+20)}><Icon name="plus" size={16}/></button></div></div>{passage&&<p role="status" className="passage-status">{match?'First matching passage highlighted.':'The exact quoted passage was not found in the submitted text. Verify the evidence manually.'}{onReturn&&<button type="button" className="text-link" onClick={onReturn}>Return to evidence <Icon name="arrow" size={15}/></button>}</p>}<div ref={documentRef} className={'document-preview zoom-'+zoom} tabIndex={0} aria-label={label}>{match?<>{text.slice(0,match.start)}<mark ref={markRef}>{text.slice(match.start,match.end)}</mark>{text.slice(match.end)}</>:text}</div></div>;
}
function Skills({ items, type = 'neutral' }) {
  return items.length ? <div className="skill-tags">{items.map(skill => <span key={skill} className={'skill ' + type}>{type === 'success' && <Icon name="check" size={12}/>} {skill}</span>)}</div> : <span className="muted">None</span>;
}
function TrendChart({ rows, average }) {
  if (!rows.length) return <Empty icon="chart" title="No score trends yet">Complete an analysis with recognized job skills to see your match score history.</Empty>;
  if (rows.length === 1) return <div className="single-trend"><div className="chart-stat"><strong>{displayScore(rows[0].score, 1)}</strong><span>Latest recorded match</span></div><Progress value={rows[0].score} label="Latest recorded match"/><p>{rows[0].title}{rows[0].company ? ' · '+rows[0].company : ''}</p><small className="muted">Complete another analysis to see your trend over time.</small></div>;
  const width = 580, height = 190, x0 = 36, y0 = 10, chartW = 522, chartH = 142;
  const coordinates = rows.map((r, i) => [x0 + (rows.length === 1 ? chartW / 2 : chartW * i / (rows.length - 1)), y0 + chartH * (1 - r.score / 100)]);
  const path = coordinates.map(([x,y], i) => (i ? 'L' : 'M') + x + ',' + y).join(' ');
  const area = path + ' L' + coordinates.at(-1)[0] + ',' + (y0+chartH) + ' L' + coordinates[0][0] + ',' + (y0+chartH) + ' Z';
  return <div className="chart-content"><div className="chart-stat"><strong>{displayScore(average, 1)}</strong><span>Average recorded score</span></div><svg className="trend-chart" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={'Compatibility trend for ' + rows.length + ' recent analyses'}>

    {[100,75,50,25,0].map(tick => <g key={tick}><text x={2} y={y0 + chartH * (1 - tick/100) + 4}>{tick}%</text><line x1={x0} y1={y0 + chartH * (1 - tick/100)} x2={x0+chartW} y2={y0 + chartH * (1 - tick/100)}/></g>)}
    {rows.length > 1 && <path d={area} fill="var(--chart-fill)"/>}<path d={path} fill="none" stroke="var(--chart-turquoise)" strokeWidth="2.7" strokeLinejoin="round"/>
    {coordinates.map(([x,y], i) => <circle key={i} cx={x} cy={y} r="4.5" className="chart-point"><title>{rows[i].time + ': ' + displayScore(rows[i].score, 2)}</title></circle>)}
    {coordinates.filter((_,i) => i === 0 || i === coordinates.length - 1 || coordinates.length > 4 && i === Math.floor(coordinates.length / 2)).map(([x], i, arr) => <text key={x} x={x} y={height-10} textAnchor={i === 0 && arr.length > 1 ? 'start' : i === arr.length-1 && arr.length > 1 ? 'end' : 'middle'}>{rows[coordinates.findIndex(p => p[0] === x)].time.slice(0,10)}</text>)}
  </svg><div className="chart-mobile-summary">{rows.slice(-4).map((row,i)=><div key={row.id+':'+i}><div><span>{row.time.slice(0,10)}</span><strong>{displayScore(row.score)}</strong></div><Progress value={row.score} label={'Match score on '+row.time.slice(0,10)}/></div>)}</div><div className="chart-legend"><span/> Recent numeric match scores <small>Oldest to newest</small></div></div>;
}
function Metrics({ stats, workspace, history, notice, historyNotice, records, careerError }) {
  const latestAts = records?.ats?.[0]?.data;
  const metrics = [
    ['Resume readiness', latestAts?.score != null ? latestAts.score + '/100' : 'Not checked', 'shield', latestAts ? 'Latest ATS estimate' : 'Run an ATS scan', records, 'ats', careerError],
    ['Average job match', displayScore(stats.average, 1), 'target', 'Across scored comparisons', history, 'history', historyNotice?.error],
    ['Saved resumes', stats.resumes, 'document', 'Ready to reuse', workspace, 'resumes', notice?.error],
    ['Tracked applications', records?.applications?.length ?? 0, 'briefcase', 'Your application pipeline', records, 'tracker', careerError],
  ];
  return <div className="metrics-grid">{metrics.map(([label, value, icon, hint, loaded, page, error], index) => {
    const score=index===0?latestAts?.score:index===1?stats.average:null;
    return <a href={'#'+page} className={'metric '+(index===0?'metric-emphasis':'')} data-metric={page} key={label}>
      <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={19}/></span></div>
      {loaded?<strong className={typeof value==='string'&&value.length>8?'metric-small-value':''}>{value}</strong>:<strong aria-label={label+(error?' unavailable':' is loading')}>—</strong>}
      {loaded&&Number.isFinite(score)&&<progress className="metric-progress" max={100} value={Math.max(0,Math.min(100,score))} aria-label={label}/>}
      <small>{error&&!loaded?'Unavailable':hint}<Icon name="arrow" size={15}/></small>
    </a>;
  })}</div>;
}

function HistoryTable({ rows, minimal = false, request, retry }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="table-wrap"><table className="data-table"><thead><tr><th>Candidate / resume</th><th>Job opportunity</th><th>Match</th><th>Date &amp; time</th>{!minimal && <th>Status</th>}<th><span className="sr-only">Details</span></th></tr></thead><tbody>
    {rows.map((row, index) => <HistoryRow key={row.id + ':' + index} row={row} minimal={minimal} expanded={expanded === index} onExpand={() => setExpanded(expanded === index ? null : index)} request={request} retry={retry}/>)}
  </tbody></table></div>;
}
function HistoryRow({ row, minimal, expanded, onExpand, request, retry }) {
  return <><tr><td data-label="Resume"><div className="table-person"><span className="mini-avatar">{row.candidate.slice(0,1).toUpperCase()}</span><strong>{row.candidate}</strong></div></td><td data-label="Opportunity"><strong>{row.title}</strong><small>{row.company || '—'}</small></td><td data-label="Match"><ScoreBadge value={row.score} exact/></td><td data-label="Date"><span>{row.time ? row.time.slice(0,10) : '—'}</span><small>{row.time ? row.time.slice(11) + ' IST' : ''}</small></td>{!minimal && <td data-label="Status"><span className="completed"><Icon name="check" size={13}/> Completed</span></td>}<td data-label="Details"><button className="icon-btn" type="button" title="Analysis details" aria-label={'Details for ' + row.title} aria-expanded={expanded} onClick={onExpand}><Icon name={expanded ? 'down' : 'chevron'} size={17}/></button></td></tr>
    {expanded && <tr className="detail-row"><td colSpan={minimal ? 5 : 6}><div className="history-detail"><div><h4>Matched skills</h4><Skills items={row.matched} type="success"/></div><div><h4>Requirements to review</h4><Skills items={row.missing} type="warning"/></div>{!row.time && <p>{row.raw}</p>}{!minimal&&request&&/^\d+$/.test(row.id)&&<RecordActions request={request} endpoint="/history-delete" id={row.id} label="history summary" description="Remove this score from your summary history. A separately saved evidence report remains in the detailed archive." onChange={retry}/>}</div></td></tr>}</>;
}
function Overview({ username, workspace, history, notice, historyNotice, retry, newResume, records, careerError, retryCareer }) {
  const stats = summarize(workspace, history),nextAction=nextCareerAction(workspace,history,records);
  const displayName = username.includes('@') ? username.split('@')[0].split(/[._-]/)[0] : username.split(' ')[0];
  const greeting = displayName ? displayName.charAt(0).toUpperCase()+displayName.slice(1) : 'there';
  return <><PageHeading title={'Welcome back, '+greeting+'.'} action={<><Button icon="upload" onClick={newResume}>Upload resume</Button><LinkButton page="jobs" icon="plus">Import job</LinkButton></>}>Your career workspace at a glance.</PageHeading>
  <Notice notice={notice||historyNotice}/>{(notice?.error||historyNotice?.error||careerError) && <Button variant="secondary" onClick={()=>{void retry();if(careerError)void retryCareer();}} icon="history">Retry loading</Button>}
  {nextAction&&<section className="next-action"><div><span className="identity-eyebrow"><Icon name="target" size={16}/> Recommended next action</span><h2>{nextAction.title}</h2><p>{nextAction.detail}</p></div><LinkButton page={nextAction.page} variant="primary" icon="arrow">Continue</LinkButton></section>}
  <Metrics stats={stats} workspace={workspace} history={history} notice={notice} historyNotice={historyNotice} records={records} careerError={careerError}/>
  {workspace && !workspace.resumes.length && <section className="overview-start"><div className="start-copy"><span className="start-label"><Icon name="spark" size={15}/> Get started</span><h2>Make your next move count.</h2><p>Add your first resume, then compare it with a job you want.</p><Button icon="arrow" className="banner-btn" onClick={newResume}>Add your first resume</Button></div><div className="start-steps"><a className="start-step" href="#ats"><span className="step-illustration"><Icon name="shield" size={22}/></span><span><strong>Check document readiness</strong><small>Review structure and ATS parsing risks</small></span><Icon name="chevron" size={17}/></a><a className="start-step" href="#jobs"><span className="step-illustration"><Icon name="briefcase" size={22}/></span><span><strong>Import an opportunity</strong><small>Use a supported listing URL or paste requirements</small></span><Icon name="chevron" size={17}/></a></div></section>}
  <div className="overview-grid"><Section title="Compatibility trend" subtitle="Match scores from your recent comparisons" icon="chart" >{!history ? (historyNotice?.error?<p className="muted">Match history unavailable.</p>:<LoadingStatus>Loading match history…</LoadingStatus>) : <TrendChart rows={stats.trend} average={stats.average}/>}</Section>
    <Section title="Top matched opportunities" subtitle="Highest recorded qualification matches" icon="target" action={<a className="text-link" href="#comparison">Compare <Icon name="arrow" size={15}/></a>}>{!history ? (historyNotice?.error?<p className="muted">Match history unavailable.</p>:<LoadingStatus>Loading matched opportunities…</LoadingStatus>) : stats.best.length ? <div className="opportunity-list">{stats.best.map(row => <div className="opportunity" key={row.title + row.company}><span className="opportunity-icon"><Icon name="briefcase" size={19}/></span><div><strong>{row.title}</strong><small>{row.company}</small><Progress value={row.score}/></div><ScoreBadge value={row.score}/></div>)}</div> : <Empty icon="target" title="Discover your best fit" action={<LinkButton page="analysis">Analyze a resume</LinkButton>}>Compare your resume with saved opportunities to see your strongest matches.</Empty>}</Section></div>
  <CareerOverview records={records} error={careerError}/>
  <Section title="Recent analysis activity" subtitle="Latest resume and job comparisons" icon="history" action={<a className="text-link" href="#history">View history <Icon name="arrow" size={16}/></a>}>{!history ? (historyNotice?.error?<p className="muted">Match history unavailable.</p>:<LoadingStatus>Loading recent activity…</LoadingStatus>) : stats.recent.length ? <HistoryTable rows={stats.recent} minimal/> : <Empty icon="history" title="No analyses yet">Your recent comparisons will appear here.</Empty>}</Section></>;
}

function Upload({ id, request, disabled, busy, setBusy, onText }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState(null);
  async function read(chosen) {
    if (!chosen || disabled || busy) return;
    const ext = chosen.name.split('.').pop().toLowerCase();
    setFile(null);
    if (!['pdf','docx'].includes(ext) || chosen.size > 5 * 1024 * 1024 || chosen.size === 0) {
      if (input.current) input.current.value = '';
      setNotice({ error: true, message: 'Choose a non-empty PDF or DOCX file up to 5 MB.' }); return;
    }
    setBusy(true); setNotice({ busy: true, message: 'Reading ' + chosen.name + '…' });
    try { const text = await request('/extract?' + ext, chosen); onText(text); setFile(chosen); setNotice({ message: 'Document imported. Review the extracted text below.' }); }
    catch (e) { if (input.current) input.current.value = ''; setNotice({ error: true, message: e.message }); }
    finally { setBusy(false); }
  }
  return <div className="upload-area"><div className={'dropzone ' + (drag ? 'dragging ' : '') + (disabled || busy ? 'disabled' : '')} onDragOver={e => {e.preventDefault(); if (!disabled && !busy) setDrag(true);}} onDragLeave={() => setDrag(false)} onDrop={e => {e.preventDefault();setDrag(false);if (input.current) input.current.value='';read(e.dataTransfer.files[0]);}}>
    <span className="upload-icon"><Icon name="upload" size={25}/></span><div className="dropzone-copy"><strong>Drop your document here</strong><small>PDF or DOCX · up to 5 MB</small></div><label htmlFor={id} className="btn secondary upload-button">Browse files</label><input ref={input} id={id} type="file" accept=".pdf,.docx" disabled={disabled || busy} aria-describedby={id + '-status'} onChange={e => read(e.target.files[0])}/></div>
    {file && <div className="file-preview"><span className="section-icon"><Icon name="document"/></span><div><strong>{file.name}</strong><small>{Math.max(1,Math.ceil(file.size/1024))} KB · {file.name.split('.').pop().toUpperCase()} · Text extracted</small></div><Icon name="check" size={19}/></div>}<Notice id={id + '-status'} notice={notice}/></div>;
}

function ReportActions({ request, match, resumeId }) {
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  async function save() {
    setBusy(true); setNotice(null);
    try { await request('/report', new URLSearchParams({saved: String(resumeId), job: String(match.jobId), report: match.report})); setNotice({ message: 'Report saved to Supabase.' }); }
    catch (e) { setNotice({ error:true,message:e.message }); }
    finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([match.report],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a'); link.href=url; link.download='match-report.txt'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <><div className="report-actions"><Button variant="secondary" icon="download" onClick={download}>Download report</Button><Button variant="secondary" icon="document" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save report'}</Button></div><Notice notice={notice}/></>;
}
function MatchDetails({ match, resumeId, request, full = false, onContinue, onInspect, previewText }) {
  const score = scoreValue(match);
  if(match.intelligence) return <EvidenceMatch match={match} score={score} resumeId={resumeId} request={request} full={full} onContinue={onContinue} onInspect={onInspect} previewText={previewText}/>;
  return <div className="match-details"><div className="score-summary"><div className="score-summary-main"><span className="eyebrow">Required skill coverage</span><Score value={score} large={full}/></div><div className="coverage-stats"><div><span>Matched</span><strong>{match.matched.length}<small> / {match.requiredCount}</small></strong></div><div><span>Missing</span><strong>{match.missing.length}</strong></div></div><p>{score === null ? 'No recognizable required skills.' : 'Based on recognized skills required for this role.'}</p></div>
    <div className="recommendation"><Icon name="arrow" size={18}/><div><strong>Recommended next step</strong><p>{match.recommendation}</p></div></div>
    <div className="skills-group"><div><h4><span className="skill-dot warning"/> Skills to address <small>{match.missing.length}</small></h4><Skills items={skillList(match.missing)} type="warning"/></div><div><h4><span className="skill-dot success"/> Matching skills <small>{match.matched.length}</small></h4><Skills items={skillList(match.matched)} type="success"/></div></div>
    <p className="method-note">This score compares recognized job skills; it does not assess resume formatting or ATS parsing.</p><ReportActions request={request} match={match} resumeId={resumeId}/></div>;
}
function Results({ data, request, ranked, resultRef, busy, onContinue, onInspect }) {
  const [expanded,setExpanded] = useState(null);
  useEffect(()=>{setExpanded(data?.matches?.[0]?.jobId ?? null);},[data]);
  return <div className="results-column" ref={resultRef}>
    <Section className={data ? 'results-card has-results' : 'results-card'} title={ranked ? 'Ranked opportunities' : 'Analysis results'} subtitle={data ? data.name + (data.resumeId ? ' · Resume #' + data.resumeId : '') : 'Compare a resume against job requirements'} icon={ranked ? 'compare' : 'target'}>
      {busy ? <div className="result-loading" role="status"><span className="spinner"/><h3>Analyzing your resume</h3><p>Comparing recognized skills with job requirements…</p></div> : !data ? <Empty icon="scan" title="Ready when you are">Select a resume and {ranked ? 'compare it with all saved jobs' : 'choose a job description'} to discover your match score and skill gaps.</Empty> : <><div className="results-meta"><span>{data.matches.length} {data.matches.length === 1 ? 'opportunity' : 'opportunities'}</span><span className="completed"><Icon name="check" size={14}/> Analysis complete</span></div>
      {data.matches.map((match,index) => <article className={'match-card ' + (index === 0 && scoreValue(match) !== null && data.matches.length > 1 ? 'top-match' : '')} key={match.jobId}><div className="match-title"><div className="match-company-icon"><Icon name="briefcase" size={21}/></div><div><h3>{match.title}</h3><p>{match.company}</p>{index === 0 && scoreValue(match) !== null && data.matches.length > 1 && <span className="best-label"><Icon name="spark" size={12}/> TOP MATCH</span>}</div>{(ranked||data.matches.length>1)&&<ScoreBadge value={scoreValue(match)} exact/>}</div>
      {ranked || data.matches.length > 1 ? <><div className="ranked-progress"><Progress value={scoreValue(match)}/><div><span>{match.matched.length} matched</span><span>{match.missing.length} to review</span></div></div><button type="button" className="expand-detail" aria-expanded={expanded === match.jobId} onClick={()=>setExpanded(expanded === match.jobId ? null : match.jobId)}>{expanded === match.jobId ? 'Hide details' : 'View analysis details'}<Icon name={expanded === match.jobId ? 'down' : 'chevron'} size={16}/></button>{expanded === match.jobId && <MatchDetails match={match} request={request} resumeId={data.resumeId} onContinue={onContinue} onInspect={onInspect} previewText={data.previewText}/>}</> : <MatchDetails match={match} request={request} resumeId={data.resumeId} full onContinue={onContinue} onInspect={onInspect} previewText={data.previewText}/>}</article>)}<div className="detected"><h4>Skills detected in resume</h4><Skills items={data.skills}/></div></>}
    </Section>
  </div>;
}
function Analysis({ request, workspace, selected, setSelected, forceSave, setForceSave, refresh, refreshHistory, ranked, data, setData, notify, initialJob, onContinue }) {
  const [job,setJob] = useState(''); const [compareIds,setCompareIds]=useState([]);
  useEffect(()=>{if(initialJob!=null&&!ranked)setJob(String(initialJob.id??''));},[initialJob,ranked]);
  const [nameEdit,setNameEdit] = useState(null);
  const [detectedName,setDetectedName] = useState('');
  const prefix = ranked ? 'ranking-' : 'analysis-';
  const [text,setText] = useState('');
  const [save,setSave] = useState(forceSave);
  const [uploading,setUploading] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  const resultRef = useRef(null),waiting=useRef(null),inspectionRef=useRef(null);
  const [setupOpen,setSetupOpen]=useState(true),[passage,setPassage]=useState(null),[analysisView,setAnalysisView]=useState('report');
  const evidenceTrigger=useRef(null);
  function inspect(quote,trigger){evidenceTrigger.current=trigger;setPassage({quote});setAnalysisView("document");requestAnimationFrame(()=>{inspectionRef.current?.scrollIntoView({block:"nearest",behavior:"auto"});inspectionRef.current?.querySelector(".document-preview")?.focus({preventScroll:true});});}
  useEffect(()=>{setSetupOpen(!data);setPassage(null);setAnalysisView("report");},[data]);
  useEffect(()=>{if(forceSave){setSave(true);setForceSave(false);}},[forceSave,setForceSave]);
  useEffect(()=>{if(workspace && selected && !workspace.resumes.some(r=>String(r.id)===selected)) setSelected('');},[workspace,selected,setSelected]);
  useEffect(()=>{if(workspace && job && !workspace.jobs.some(j=>String(j.id)===job)) setJob('');},[workspace,job]);
  async function saveOnly(){
    if(!text.trim()||!(nameEdit??detectedName).trim()){setNotice({error:true,message:'Enter a candidate name and resume text.'});return;}
    setBusy(true);setNotice(null);
    try{const saved=await request('/resume-save',new URLSearchParams({name:nameEdit??detectedName,resume:text,save:'yes'}));await refresh();setSelected(String(saved.id));setNotice({message:'Resume saved. You can now extract your profile or match it to a job.'});}
    catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}
  }
  function imported(value) { setText(value); setDetectedName(detectCandidateName(value)); setNameEdit(previous => previous?.trim() ? previous : null); }
  async function submit(event) {
    event.preventDefault(); if (busy || uploading || !workspace) return;
    if (!workspace.jobs.length) {setNotice({error:true,message:'Add a job before comparing your resume.'});return;}
    const form = new URLSearchParams(new FormData(event.currentTarget));
    if (ranked && compareIds.length) form.set('jobIds', compareIds.join(',')); setBusy(true);setNotice({busy:true,message:'Analyzing evidence and job requirements...'});
    try {
      const controller=new AbortController();waiting.current=controller;
      const result = await request('/match',form,{signal:controller.signal});
      setData({...result, previewText: result.previewText});setSetupOpen(false); setNotice({message: result.matches.length + (result.matches.length===1?' match':' matches') + ' added to history.'}); notify({message:'Analysis completed successfully.'});
      if (form.get('save') && !form.get('saved')) {
        setSave(false);
        try { await refresh(); setSelected(String(result.resumeId)); }
        catch { setNotice({error:true,message:'Analysis and resume saved. Refresh to update the saved resume list.'}); }
      }
      void refreshHistory();
      if (window.matchMedia('(max-width: 1000px)').matches) resultRef.current?.scrollIntoView({block:'start'});
    } catch(e) {setNotice({error:true,message:e.message});}
    finally {waiting.current=null;setBusy(false);}
  }
  return <><PageHeading eyebrow={ranked ? 'OPPORTUNITY INTELLIGENCE' : 'CAREER INTELLIGENCE'} title={ranked ? 'Job comparison' : 'Resume analysis'} action={<><LinkButton page="jobs" icon="plus">Add job description</LinkButton>{!ranked&&<LinkButton page="ats" icon="shield">ATS readiness</LinkButton>}</>}>{ranked ? 'Compare selected saved opportunities and identify your strongest qualification alignment.' : 'Understand how your skills align with a role and identify the gaps that matter.'}</PageHeading>
    {data?.previewText&&<div className="service-view-switch" role="group" aria-label="Analysis view"><button type="button" aria-pressed={analysisView==="report"} onClick={()=>setAnalysisView("report")}>Analysis report</button><button type="button" aria-pressed={analysisView==="document"} onClick={()=>setAnalysisView("document")}>Submitted resume</button></div>}<div className={'analysis-layout ' + (data ? 'with-results' : '')} data-view={analysisView}><div className="setup-column"><Section className="analysis-setup" title={data&&!setupOpen?'Inputs':ranked?'Comparison setup':'Resume and target role'} action={data&&<Button type="button" variant="secondary" icon={setupOpen?"minus":"plus"} aria-expanded={setupOpen} aria-controls={prefix+"setup"} onClick={()=>setSetupOpen(v=>!v)}>{setupOpen?"Hide setup":"Change inputs"}</Button>}>
      <form className="form-stack" id={prefix+"setup"} hidden={!setupOpen&&!busy} onSubmit={submit}>
        <div className="step-label"><span>1</span> Resume</div>
        <label htmlFor={prefix + "resume-select"}>Choose a resume</label><select id={prefix + "resume-select"} name="saved" value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy || uploading}><option value="">Upload or paste a new resume</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select>
        <fieldset disabled={Boolean(selected)||busy} hidden={Boolean(selected)} className="form-stack">
          <Upload id={prefix + "resume-upload"} request={request} disabled={busy||Boolean(selected)} busy={uploading} setBusy={setUploading} onText={imported}/>
          <label htmlFor={prefix + "candidate-name"}>Candidate name</label><input id={prefix + "candidate-name"} name="name" maxLength={120} value={nameEdit ?? detectedName} onChange={e=>setNameEdit(e.target.value)} placeholder="e.g. Alex Morgan" required/>
          <label htmlFor={prefix + "resume-text"}>Resume text / preview <small>{text.length.toLocaleString()} / 100,000</small></label><textarea id={prefix + "resume-text"} name="resume" rows={5} value={text} maxLength={100000} onChange={e=>setText(e.target.value)} placeholder="Paste your resume here or review extracted document text." required/>
          {text.length>100000&&<Notice notice={{error:true,message:'Shorten the resume to 100,000 characters.'}}/>}<label className="checkbox-row"><input type="checkbox" name="save" value="yes" checked={save} onChange={e=>setSave(e.target.checked)}/><span>Save this resume for future comparisons</span></label>
        </fieldset>
        {selected && <div className="selected-resume"><Icon name="check" size={18}/><div><strong>Saved resume selected</strong><small>The saved document will be used for this analysis.</small></div></div>}
        {!selected&&<Button type="button" variant="secondary" disabled={busy||uploading} onClick={saveOnly}>Save resume without matching</Button>}<div className="step-label"><span>2</span> Job requirements</div>
        {ranked ? <><input type="hidden" name="job" value=""/><p className="method-note">Choose up to 10 opportunities (none selected = all).</p><div className="compare-options" role="group" aria-label="Opportunities to compare">{workspace?.jobs.map(j=><label key={j.id} className="checkbox-row"><input type="checkbox" checked={compareIds.includes(j.id)} disabled={busy||(!compareIds.includes(j.id)&&compareIds.length>=10)} onChange={e=>setCompareIds(ids=>e.target.checked?[...ids,j.id]:ids.filter(id=>id!==j.id))}/><span>{j.title} · {j.company}</span></label>)}</div></> : <><label htmlFor={prefix + "job-select"}>Job description</label><select id={prefix + "job-select"} name="job" value={job} onChange={e=>setJob(e.target.value)} disabled={busy}><option value="">Rank all saved jobs</option>{workspace?.jobs.map(j=><option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}</select></>}
        {workspace?.jobs.length === 0 && <div className="inline-hint"><Icon name="alert" size={17}/> <span><a href="#jobs">Add a job description</a> to start your first analysis.</span></div>}
        <p className="method-note">Analysis sends the selected resume and job text to your configured AI provider. Compatibility is not an ATS or hiring prediction.</p><Button type="submit" className="wide-btn" icon={ranked?'compare':'scan'} disabled={!workspace||busy||uploading||text.length>100000&&!selected} formNoValidate={workspace?.jobs.length===0}>{busy ? 'Analyzing…' : ranked ? 'Compare selected jobs' : 'Analyze resume'}</Button>{busy&&<div className="analysis-wait"><p>Evidence extraction and comparison may take time. You can stop waiting, but the server may still finish and save the result.</p><Button type="button" variant="secondary" onClick={()=>waiting.current?.abort()}>Stop waiting</Button></div>}<Notice notice={notice}/>
      </form></Section>{data?.previewText && <Section className="preview-card" title="Analyzed resume" subtitle="Extracted text from the submitted document"><DocumentPreview text={data.previewText} label="Submitted resume text" passage={passage} inspectionRef={inspectionRef} onReturn={()=>{setAnalysisView("report");requestAnimationFrame(()=>{evidenceTrigger.current?.focus();evidenceTrigger.current?.scrollIntoView({block:"nearest"});});}}/></Section>}</div><Results data={data} request={request} ranked={ranked} resultRef={resultRef} busy={busy} onContinue={onContinue} onInspect={inspect}/></div></>;
}

function Search({ value, setValue, placeholder }) {
  return <div className="search-field"><Icon name="search" size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>setValue(e.target.value)}/>{value && <button type="button" className="icon-btn" aria-label="Clear search" onClick={()=>setValue('')}><Icon name="close" size={15}/></button>}</div>;
}
function SavedResumes({ workspace, workspaceError, onReuse, onNew, onAts, request, onMutation }) {
  const previewRef=useRef(null);
  const [preview,setPreview]=useState(null),[previewError,setPreviewError]=useState(null),[previewBusy,setPreviewBusy]=useState(false),[versions,setVersions]=useState([]);
  async function loadVersions(){try{const d=await request('/career?versions');setVersions(d.versions||[]);}catch(e){setPreviewError(e.message);}}
  useEffect(()=>{void loadVersions();},[request]);
  async function changed(){setPreview(null);await onMutation();await loadVersions();}
  async function view(id){setPreviewBusy(true);setPreviewError(null);try{setPreview(await request('/resume-preview',new URLSearchParams({saved:String(id)})));requestAnimationFrame(()=>previewRef.current?.scrollIntoView({block:"nearest",behavior:"auto"}));}catch(e){setPreviewError(e.message);}finally{setPreviewBusy(false);}}
  const [query,setQuery] = useState('');
  const all = workspace?.resumes ?? [];
  const rows = all.filter(item => (item.name + ' ' + item.id).toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="YOUR DOCUMENT LIBRARY" title="Saved resumes" action={<Button icon="plus" onClick={onNew}>Add a resume</Button>}>Manage your saved resume references and reuse them for future analyses.</PageHeading>
    <div className="library-workspace"><div className="library-list"><Section title="Resume library" icon="document" subtitle={workspace?all.length + ' saved ' + (all.length === 1 ? 'resume' : 'resumes'):'Your saved documents'} action={<Search value={query} setValue={setQuery} placeholder="Search resumes…"/>}>
      {!workspace ? (workspaceError?<p className="muted">Resume library unavailable. Retry loading above.</p>:<LoadingStatus>Loading saved resumes…</LoadingStatus>) : rows.length ? <div className="resume-grid">{rows.map(resume=><article className="resume-card" key={resume.id}><span className="file-icon"><Icon name="document" size={26}/></span><div className="resume-card-copy"><h3>{resume.name}</h3><p>Resume #{resume.id}</p></div><span className="pill success"><Icon name="check" size={13}/> Saved</span><div className="resume-actions"><Button variant="secondary" icon="scan" onClick={()=>onReuse(resume.id)}>Match resume</Button><Button variant="secondary" disabled={previewBusy} onClick={()=>view(resume.id)}>Preview</Button><Button variant="secondary" icon="shield" onClick={()=>onAts(resume.id)}>ATS check</Button><RecordActions request={request} endpoint="/resume-delete" id={resume.id} label={resume.name} description="Delete this resume and its directly linked analyses. Separate versions stay saved; older unlinked summaries or exported reports can remain. Review History and Settings to manage those records." onChange={changed} rename/></div></article>)}</div> : <Empty icon="document" title={all.length ? 'No matching resumes' : 'No saved resumes yet'} action={all.length ? <Button variant="secondary" onClick={()=>setQuery('')}>Clear search</Button> : <Button icon="plus" onClick={onNew}>Add a resume</Button>}>{all.length ? 'Try a different candidate name or resume number.' : 'Analyze a resume with the save option selected to build your library.'}</Empty>}
    </Section>{versions.length>0&&<Section title="Version history" subtitle="Tailored versions saved from original resumes">{versions.map(({data:v,id})=><div key={id} className="career-list-row"><div><h3>{v.name}</h3><small>Version #{v.id} · {v.originalId?'Original #'+v.originalId:'Original removed'}</small></div><Button variant="secondary" onClick={()=>view(v.id)}>Preview version</Button></div>)}</Section>}</div><aside className="library-preview" ref={previewRef} aria-label="Document reader"><Notice notice={previewError?{error:true,message:previewError}:null}/>{previewBusy&&<LoadingStatus>Opening resume preview.</LoadingStatus>}{preview?<Section title={preview.name} subtitle="Saved document text" action={<Button variant="secondary" icon="close" onClick={()=>setPreview(null)}>Close</Button>}><DocumentPreview text={preview.text}/></Section>:!previewBusy&&<Section title="Document reader"><Empty icon="document" title="Open a saved resume">Select Preview beside a document to inspect its extracted text without leaving the library.</Empty></Section>}</aside></div></>;
}
function Jobs({ workspace, workspaceError, request, refresh, notify, onMatch, onMutation }) {
  const [jobEdits,setJobEdits]=useState({});
  const [url,setUrl]=useState('');
  const [location,setLocation]=useState('');
  const [employmentType,setEmploymentType]=useState('');
  const [importBusy,setImportBusy]=useState(false);
  async function importUrl(){
    setImportBusy(true);setNotice(null);
    try{const job=await request('/job-import',new URLSearchParams({url}));setJobEdits({title:job.title,company:job.company});setDescription(job.description);setLocation(job.location||'');setEmploymentType(job.employmentType||'');setNotice({message:'Listing imported. Verify the company and details before saving.'});}
    catch(e){setNotice({error:true,message:e.message});}finally{setImportBusy(false);}
  }
  const [jobDetails,setJobDetails]=useState({});
  const [description,setDescription]=useState('');
  const [uploading,setUploading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState(null);
  const [query,setQuery]=useState('');
  const [revision,setRevision]=useState(0);
  const all=workspace?.jobs??[];
  const [locationFilter,setLocationFilter]=useState(''), [typeFilter,setTypeFilter]=useState('');
  const locations=[...new Set(all.map(j=>j.location).filter(Boolean))].sort();
  const types=[...new Set(all.map(j=>j.employmentType).filter(Boolean))].sort();
  const jobs=all.filter(j=>[j.title,j.company,j.location,j.employmentType].filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase())&&(!locationFilter||j.location===locationFilter)&&(!typeFilter||j.employmentType===typeFilter));
  function imported(text) {setDescription(text);setJobDetails(detectJobDetails(text));setJobEdits(({title,company})=>({title:title?.trim()?title:undefined,company:company?.trim()?company:undefined}));}
  async function submit(event) {
    event.preventDefault();if(saving||uploading||description.length>20000)return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setSaving(true);setNotice(null);
    try {await request('/jobs',form);setJobEdits({});setJobDetails({});setDescription('');setUrl('');setLocation('');setEmploymentType('');setRevision(r=>r+1);setNotice({message:'Job description saved.'});notify({message:'Job description saved.'});try{await refresh();}catch{setNotice({error:true,message:'Job saved. Refresh to update the list.'});}}
    catch(e){setNotice({error:true,message:e.message});}finally{setSaving(false);}
  }
  return <><PageHeading eyebrow="YOUR OPPORTUNITIES" title="Job explorer" action={<LinkButton page="comparison" icon="compare">Compare jobs</LinkButton>}>Build a library of roles and requirements to compare against your resumes.</PageHeading><div className="jobs-layout">
    <Section className="job-composer" title="Import an opportunity" subtitle="Enter role details or import a document" icon="plus"><form className="form-stack" onSubmit={submit}><label htmlFor="job-url">Listing URL</label><div className="import-row"><input id="job-url" name="url" type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://jobs.lever.co/..." maxLength={2000}/><Button type="button" variant="secondary" disabled={!url||importBusy||saving} onClick={importUrl}>{importBusy?'Importing…':'Import'}</Button></div><p className="method-note">Direct import: public Greenhouse and Lever postings. For LinkedIn, Indeed, Naukri and other sites, paste or upload the description and keep its original link.</p><label htmlFor="job-title">Job title</label><input id="job-title" name="title" maxLength={120} value={jobEdits.title ?? jobDetails.title ?? ''} onChange={e=>setJobEdits(prev=>({...prev,title:e.target.value}))} placeholder="e.g. Frontend Developer" required/><label htmlFor="company">Company</label><input id="company" name="company" maxLength={120} value={jobEdits.company ?? jobDetails.company ?? ''} onChange={e=>setJobEdits(prev=>({...prev,company:e.target.value}))} placeholder="Company name" required/><details className="advanced-fields" open={location||employmentType?true:undefined}><summary>Location and employment type <Icon name="down" size={16}/></summary><div className="form-stack"><label htmlFor="job-location">Location (optional)</label><input id="job-location" name="location" value={location} onChange={e=>setLocation(e.target.value)} maxLength={200}/><label htmlFor="job-type">Employment type (optional)</label><input id="job-type" name="employmentType" value={employmentType} onChange={e=>setEmploymentType(e.target.value)} maxLength={100}/></div></details><Upload key={revision} id="job-upload" request={request} disabled={saving} busy={uploading} setBusy={setUploading} onText={imported}/><label htmlFor="description">Job description or required skills <small>{description.length.toLocaleString()} / 20,000</small></label><textarea id="description" name="description" rows={7} maxLength={20000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Paste the full job description or list the required skills." readOnly={saving||uploading} required/>{description.length>20000&&<Notice notice={{error:true,message:'Shorten the description to 20,000 characters.'}}/>}<Button icon="plus" type="submit" disabled={importBusy||saving||uploading||description.length>20000} className="wide-btn">{saving?'Saving…':'Save job description'}</Button><Notice notice={notice}/></form></Section>
    <Section className="job-library" title="Saved opportunities" icon="briefcase" subtitle={workspace?all.length+' saved job descriptions':'Your saved opportunities'} action={<Search value={query} setValue={setQuery} placeholder="Search saved jobs"/>}><div className="job-filter-row"><label><span>Location</span><select aria-label="Filter by location" value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value="">All locations</option>{locations.map(value=><option key={value}>{value}</option>)}</select></label><label><span>Employment type</span><select aria-label="Filter by employment type" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="">All types</option>{types.map(value=><option key={value}>{value}</option>)}</select></label></div>{!workspace?(workspaceError?<p className="muted">Job library unavailable. Retry loading above.</p>:<LoadingStatus>Loading saved jobs…</LoadingStatus>):jobs.length?<div className="job-list">{jobs.map(job=><article key={job.id} className="job-row"><span className="file-icon"><Icon name="briefcase"/></span><div><h3>{job.title}</h3><p>{job.company} · Job #{job.id}</p><div className="job-row-actions"><Button variant="secondary" icon="scan" onClick={()=>onMatch(job.id)}>Match resume</Button><RecordActions request={request} endpoint="/job-delete" id={job.id} label={job.title} description="Delete the saved job, its tracked application, and linked analysis evidence. Other jobs in a comparison are preserved." onChange={onMutation}/></div></div><div className="job-meta">{job.location&&<small>{job.location}</small>}{job.employmentType&&<small>{job.employmentType}</small>}{job.url&&<a href={job.url} target="_blank" rel="noreferrer">Original posting ↗</a>}</div></article>)}</div>:<Empty icon="briefcase" title={all.length?'No matching jobs':'No job descriptions yet'}>{all.length?'Try a different role or company.':'Add your first job description to start comparing resumes.'}</Empty>}</Section></div></>;
}
function History({ history, notice, retry, request }) {
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('all');
  const rows = (history??[]).map(parseHistory).filter(r=>(r.candidate+' '+r.title+' '+r.company).toLowerCase().includes(query.toLowerCase()) && (filter==='all'||scoreTone(r.score)===filter));
  return <><PageHeading eyebrow="YOUR CAREER JOURNEY" title="Analysis history" action={<LinkButton page="analysis" icon="scan" variant="primary">New analysis</LinkButton>}>Review your completed comparisons, match scores and skill insights.</PageHeading><Section title="All analyses" icon="history" subtitle={history?history.length+' recorded comparisons':'Your saved comparisons'}><div className="table-controls"><Search value={query} setValue={setQuery} placeholder="Search candidate, job or company…"/><select aria-label="Filter by match score" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All match scores</option><option value="success">80–100%</option><option value="warning">50–79%</option><option value="danger">Below 50%</option><option value="neutral">N/A</option></select><Button variant="secondary" icon="history" onClick={retry}>Refresh</Button></div><Notice notice={notice}/>{!history?(notice?.error?null:<LoadingStatus>Loading analysis history…</LoadingStatus>):rows.length?<HistoryTable rows={rows} request={request} retry={retry}/>:<Empty icon="history" title={history?.length?'No matching analyses':'No analyses yet'}>{history?.length?'Adjust your search or score filter.':'Run a resume analysis to start recording your results.'}</Empty>}</Section></>;
}

export default function Workspace({ username, request:upstream, onLogout, signingOut, notify, onUsernameChange }) {
  const [page,setPage]=useState(activePage);
  // Keep drafts mounted only after their editor has been opened.
  const [visited,setVisited]=useState(()=>new Set([activePage()]));
  useEffect(()=>{
    if(['analysis','comparison','jobs','ats'].includes(page))setVisited(previous=>previous.has(page)?previous:new Set([...previous,page]));
  },[page]);
  const [workspace,setWorkspace]=useState(null);
  const [overviewRecords,setOverviewRecords]=useState(null),[overviewError,setOverviewError]=useState('');
  const overviewPending=useRef(false), overviewVersion=useRef(0);
  const request=useRef(async(path,body,options)=>{const data=await upstream(path,body,options);if(body!==undefined&&!/^\/(resume-preview|extract|job-import)(\?|$)/.test(path)){overviewVersion.current++;setOverviewRecords(null);}return data;}).current;
  async function refreshCareer(){if(overviewPending.current)return;overviewPending.current=true;const version=overviewVersion.current;setOverviewError('');try{const data=await request('/career?applications,matches,ats');if(!['applications','matches','ats'].every(k=>Array.isArray(data?.[k])))throw new Error('Career data was incomplete. Please retry.');if(version===overviewVersion.current)setOverviewRecords(data);}catch(e){if(version===overviewVersion.current)setOverviewError(e.message);}finally{overviewPending.current=false;if(version!==overviewVersion.current)void refreshCareer();}}
  useEffect(()=>{if(page==='overview'&&overviewRecords===null)void refreshCareer();},[page,overviewRecords]);
  const [history,setHistory]=useState(null);
  const [notice,setNotice]=useState(null);
  const [historyNotice,setHistoryNotice]=useState(null);
  const [selected,setSelected]=useState(''); const [atsSelection,setAtsSelection]=useState('');const [mutationRevision,setMutationRevision]=useState(0),[atsSelectionRevision,setAtsSelectionRevision]=useState(0);
  const [forceSave,setForceSave]=useState(false);
  const [initialJob,setInitialJob]=useState(null);
  const [analysis,setAnalysis]=useState(null);
  const [ranking,setRanking]=useState(null);
  const [guidanceContext,setGuidanceContext]=useState(null);
  const sessionDrafts=useRef({});
  function openGuidance(page,resumeId,jobId){setGuidanceContext({page,resumeId:String(resumeId),jobId:String(jobId)});go(page);}
  const version=useRef(0), historyVersion=useRef(0), initialWorkspacePending=useRef(false);
  async function refresh() {
    const id=++version.current;
    const result=await request('/workspace');if(!Array.isArray(result?.resumes)||!Array.isArray(result?.jobs))throw new Error('Workspace data was incomplete. Please retry.');
    if(id===version.current){setWorkspace(result);setNotice(null);}
    return result;
  }
  async function refreshHistory() {
    const id=++historyVersion.current;
    try {const result=await request('/history');if(!Array.isArray(result))throw new Error('History data was incomplete. Please retry.');if(id!==historyVersion.current)return;setHistory(result);setHistoryNotice(null);}
    catch(e){if(id===historyVersion.current)setHistoryNotice({error:true,message:e.message});}
  }
  const needsWorkspace=needsWorkspaceData(page);
  async function refreshAll() {
    setNotice(null);
    await Promise.all([
      needsWorkspace ? refresh().catch(e=>setNotice({error:true,message:e.message})) : null,
      page==='overview'||page==='history' ? refreshHistory() : null
    ]);
  }
  useEffect(()=>{
    if(!needsWorkspace||workspace!==null||initialWorkspacePending.current)return;
    initialWorkspacePending.current=true;
    setNotice(null);
    void refresh().catch(e=>setNotice({error:true,message:e.message}))
      .finally(()=>{initialWorkspacePending.current=false;});
  },[needsWorkspace]);
  const needsHistory=page==='overview'||page==='history';
  useEffect(()=>{if(needsHistory && history===null)void refreshHistory();},[needsHistory]);
  useEffect(()=>{const change=()=>{setPage(activePage());window.scrollTo(0,0);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  async function onMutation(){setAnalysis(null);setRanking(null);setGuidanceContext(null);sessionDrafts.current={};setAtsSelection("");setMutationRevision(v=>v+1);await refresh();void refreshHistory();}
  function newResume(){setAnalysis(null);setSelected('');setInitialJob({id:''});setForceSave(true);go('analysis');}
  function matchJob(id){setAnalysis(null);setInitialJob({id});setForceSave(false);go('analysis');}
  function reuse(id){setAnalysis(null);setSelected(String(id));setForceSave(false);go('analysis');} function checkAts(id){setAtsSelection(String(id||''));setAtsSelectionRevision(v=>v+1);go('ats');}
  return <Shell username={username} page={page} onLogout={onLogout} signingOut={signingOut}>
    {page==='overview'&&<Overview records={overviewRecords} careerError={overviewError} retryCareer={refreshCareer} username={username} workspace={workspace} history={history} notice={notice} historyNotice={historyNotice} retry={refreshAll} newResume={newResume}/>}
    {page!=='overview'&&needsWorkspace&&notice?.error&&<div className="global-error"><Notice notice={notice}/><Button variant="secondary" onClick={refreshAll}>Retry</Button></div>}
    {(page==='analysis'||visited.has('analysis'))&&<div hidden={page!=='analysis'}><Analysis request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={forceSave} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} data={analysis} setData={setAnalysis} notify={notify} initialJob={initialJob} onContinue={openGuidance}/></div>}
    {page==='resumes'&&<SavedResumes request={request} workspace={workspace} workspaceError={notice?.error} onReuse={reuse} onNew={newResume} onAts={checkAts} onMutation={onMutation}/>}
    {(page==='ats'||visited.has('ats'))&&<div hidden={page!=='ats'}><AtsPage key={mutationRevision} request={request} workspace={workspace} initialSaved={atsSelection} selectionRevision={atsSelectionRevision}/></div>}
    {(page==='jobs'||visited.has('jobs'))&&<div hidden={page!=='jobs'}><Jobs request={request} workspace={workspace} workspaceError={notice?.error} refresh={refresh} notify={notify} onMatch={matchJob} onMutation={onMutation}/></div>}
    {(page==='comparison'||visited.has('comparison'))&&<div hidden={page!=='comparison'}><Analysis key="ranking" request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={false} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} ranked data={ranking} setData={setRanking} notify={notify} onContinue={openGuidance}/></div>}
    {page==='history'&&<><History history={history} notice={historyNotice} retry={refreshHistory} request={request}/><EvidenceHistory request={request} onMutation={refreshHistory} onContinue={openGuidance}/><div className="ats-crosslink"><Icon name="shield" size={18}/><span>Formatting diagnostics are stored separately from qualification matches.</span><LinkButton page="ats">ATS check history</LinkButton></div></>}
    {['profile','tracker','gap','roadmap','interview','copilot','tailor','settings'].includes(page)&&<CareerTools key={page} page={page} workspace={workspace} workspaceError={notice?.error} request={request} refresh={refresh} onLogout={onLogout} username={username} onUsernameChange={onUsernameChange} initialContext={guidanceContext?.page===page?guidanceContext:null} sessionDrafts={sessionDrafts}/>}
  </Shell>;
}

function EvidenceMatch({match,score,resumeId,request,full,onContinue,onInspect,previewText}){
 const data=match.intelligence;
 return <div className="match-details"><div className="score-summary"><div className="score-summary-main"><span className="eyebrow">Qualification alignment</span><Score value={score} large={full}/></div><div className="coverage-stats"><div><span>Mandatory demonstrated</span><strong>{data.mandatoryConfirmed}<small> / {data.mandatoryTotal}</small></strong></div><div><span>To verify or improve</span><strong>{match.missing.length}</strong></div></div><p>Evidence-based compatibility. Not an ATS result or a hiring probability.</p></div>
 <div className="intelligence-components">{Object.entries(data.components).map(([name,value])=><div key={name}><span>{name}</span><Progress value={value} label={name}/><strong>{value}%</strong></div>)}</div>
 {match.location&&<p>{match.location} · {match.employmentType||'Employment type not listed'}</p>}{match.url&&<a href={match.url} target="_blank" rel="noreferrer">View original listing ↗</a>}
 <div className="listing-details">{data.details?.map(d=><div key={d.field}><small>{d.field}</small><strong>{d.value}</strong></div>)}</div><EvidenceLedger requirements={data.requirements} onInspect={onInspect} previewText={previewText}/>
 <p className="method-note">Required qualifications have weight 3; preferred and unspecified have weight 1. Demonstrated = full credit, transferable = 35%, not evidenced or unmet = 0. Related experience is not proof of proficiency. Verify model interpretations manually.</p><ReportActions request={request} match={match} resumeId={resumeId}/>{onContinue&&Number(resumeId)>0&&<div className="result-next-actions"><h4>Continue with this resume and job</h4><div>{[['gap','Review skill gaps'],['tailor','Tailor resume'],['interview','Prepare interview'],['tracker','Track application']].map(([page,label])=><Button key={page} variant="secondary" onClick={()=>onContinue(page,resumeId,match.jobId)}>{label}</Button>)}</div></div>}</div>;
}
const careerTitles={profile:'My profile',tracker:'Application tracker',gap:'Skill gap analysis',roadmap:'Career roadmap',interview:'Interview preparation',copilot:'AI career copilot',tailor:'Resume tailoring',settings:'Settings'};
const careerDescriptions={profile:'Build a verified professional profile from your own experience.',tracker:'Keep opportunities, deadlines and follow-ups organized.',gap:'Identify the qualifications that matter for a real role.',roadmap:'Build a practical development plan around your target opportunity.',interview:'Practice with questions grounded in a real listing and your experience.',copilot:'Ask a question about your qualifications and next steps.',tailor:'Review suggested changes against the original resume, then save a version.',settings:'Manage your private career workspace.'};
function ProfileSummary({ profile }) {
  const categories = new Map();
  const names = {skill:'Skills',experience:'Experience',education:'Education',certification:'Certifications',project:'Projects',internship:'Internships',achievement:'Achievements',leadership:'Leadership',industry:'Industries'};
  for (const paragraph of profile.split(/\n\s*\n/)) {
    const match=paragraph.match(/^([A-Z]+):\s*([^\n]+)(?:\nEvidence:\s*([\s\S]+))?$/);
    const category=match?.[1]?.toLowerCase();
    if (!category || !names[category]) continue;
    if(!categories.has(category))categories.set(category,[]);
    categories.get(category).push({label:match[2],evidence:match[3]});
  }
  if (!categories.size) return profile.trim()?<p className="muted">Structured sections appear when your profile contains labeled extracted facts. Your full text is preserved in the editor.</p>:null;
  return <section className="profile-summary-panel" aria-label="Structured profile preview"><h3>Profile overview</h3>{categories.has('skill')&&<div className="profile-summary-section"><h4>Skills</h4><Skills items={[...new Set(categories.get('skill').map(e=>e.label))]}/></div>}{[...categories].filter(([key])=>key!=='skill').map(([key,entries])=><details key={key} className="profile-summary-section"><summary>{names[key]} <span>{entries.length}</span></summary>{entries.map((entry,i)=><div key={i}><strong>{entry.label}</strong>{entry.evidence&&<p>{entry.evidence}</p>}</div>)}</details>)}</section>;
}
function AccountUsername({username,request,onChange}) {
  const [value,setValue]=useState(username),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
  const valid=/^[a-zA-Z0-9_.-]{3,32}$/.test(value.trim());
  async function save(event){
    event.preventDefault();if(!valid||busy)return;
    setBusy(true);setNotice(null);
    try{const result=await request('/account-username',new URLSearchParams({username:value.trim()}));setValue(result.username);onChange(result.username);setNotice({message:'Username updated.'});}
    catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}
  }
  return <Section title="Account username" icon="document" subtitle="Choose the name displayed throughout Qualivern and used to sign in."><form className="form-stack" onSubmit={save}><label htmlFor="account-username">Username</label><input id="account-username" value={value} onChange={e=>setValue(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32} required/><small className="field-hint">3–32 letters, numbers, dots, underscores or hyphens. Your email and career data will stay unchanged.</small><Button type="submit" disabled={busy||!valid||value.trim().toLowerCase()===username}>{busy?'Saving…':'Save username'}</Button><Notice notice={notice}/></form></Section>;
}

function CareerTools({page,workspace,workspaceError,request,refresh,onLogout,username,onUsernameChange,initialContext,sessionDrafts}){
 const prior=sessionDrafts.current[page];
 const restored=prior&&(!initialContext||prior.context===initialContext)?prior:null;
 const [records,setRecords]=useState(null),[notice,setNotice]=useState(null),[busy,setBusy]=useState(false),[resumeId,setResumeId]=useState(restored?.resumeId??initialContext?.resumeId??''),[jobId,setJobId]=useState(restored?.jobId??initialContext?.jobId??''),[question,setQuestion]=useState(restored?.question||''),[profile,setProfile]=useState(restored?.profile||''),[result,setResult]=useState(restored?.result||null),[draft,setDraft]=useState(restored?.draft||''),[version,setVersion]=useState(restored?.version||''),[confirm,setConfirm]=useState('');
 const [recordsError,setRecordsError]=useState(''),[guidanceRevision,setGuidanceRevision]=useState(0);
 const [answeredQuestion,setAnsweredQuestion]=useState(restored?.answeredQuestion||'');
 const [contextOpen,setContextOpen]=useState(!restored?.result),[tailorView,setTailorView]=useState(restored?.tailorView||'draft');
 const [editDecisions,setEditDecisions]=useState(restored?.editDecisions||{}),[profileDirty,setProfileDirty]=useState(restored?.profileDirty||false);
 useEffect(()=>{if(['gap','roadmap','interview','copilot','tailor','profile'].includes(page))sessionDrafts.current[page]={context:initialContext,resumeId,jobId,question,result,draft,version,answeredQuestion,editDecisions,profile,profileDirty,tailorView};},[page,resumeId,jobId,question,result,draft,version,answeredQuestion,editDecisions,profile,profileDirty,tailorView]);
 const [application,setApplication]=useState({stage:'Saved',notes:'',deadline:'',followup:'',resumeId:initialContext?.resumeId||''});
 const stages=['Saved','Preparing','Applied','Interview Scheduled','Offer Received','Rejected','Withdrawn'];
 const [trackerQuery,setTrackerQuery]=useState(''),[trackerStage,setTrackerStage]=useState(''),[trackerSort,setTrackerSort]=useState('recent');
 const trackerRows=(records?.applications||[]).filter(({data:a})=>(!trackerStage||a.stage===trackerStage)&&[a.title,a.company,a.notes].filter(Boolean).join(' ').toLowerCase().includes(trackerQuery.toLowerCase())).sort((a,b)=>trackerSort==='deadline'?(a.data.deadline||'9999').localeCompare(b.data.deadline||'9999'):trackerSort==='followup'?(a.data.followup||'9999').localeCompare(b.data.followup||'9999'):String(b.updatedAt).localeCompare(String(a.updatedAt)));
 const kind=initialCareerRecordKind(page);
 async function reload(){
   if(!kind)return;
   setRecordsError('');
   const data=await request('/career?'+kind);
   if(!Array.isArray(data?.[kind]))throw new Error('Saved data was incomplete. Please retry.');
   setRecords(data);
   return data;
 }
 async function loadSaved(){
   try{
     const data=await reload();
     if(kind==='profile'&&!profileDirty)setProfile(data.profile[0]?.data?.text||'');
   }catch(e){setRecordsError(e.message);}
 }
 useEffect(()=>{if(kind)void loadSaved();},[kind]);
 const savedUnavailable=Boolean(kind&&!records);
 const savedStatus=recordsError?<><Notice notice={{error:true,message:recordsError}}/><Button variant="secondary" onClick={loadSaved}>Retry</Button></>:<LoadingStatus>{page==='profile'?'Loading your profile…':'Loading tracked applications…'}</LoadingStatus>;
 useEffect(()=>{if(page==='tracker'){const found=records?.applications?.find(a=>String(a.data.jobId)===jobId);setApplication(found?{stage:found.data.stage,notes:found.data.notes,deadline:found.data.deadline,followup:found.data.followup,resumeId:found.data.resumeId}:{stage:'Saved',notes:'',deadline:'',followup:'',resumeId:initialContext?.jobId===jobId?initialContext?.resumeId||'':''});}},[jobId,records]);
 const resumeSelect=<div className="field-pair"><label htmlFor="career-resume">Saved resume</label><select id="career-resume" value={resumeId} disabled={!workspace||busy} onChange={e=>{setResumeId(e.target.value);setResult(null);setDraft('');setVersion('');setEditDecisions({});}}><option value="">{workspace?'Select a resume':workspaceError?'Resumes unavailable':'Loading resumes…'}</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select></div>;
 const jobSelect=<div className="field-pair"><label htmlFor="career-job">Saved job</label><select id="career-job" value={jobId} disabled={!workspace||busy||page==='tracker'&&savedUnavailable} onChange={e=>{setJobId(e.target.value);setResult(null);setDraft('');setVersion('');setEditDecisions({});}}><option value="">{workspace?'Select an opportunity':workspaceError?'Jobs unavailable':'Loading jobs…'}</option>{workspace?.jobs.map(j=><option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}</select></div>;
 async function work(fn){setBusy(true);setNotice(null);try{await fn();}catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}}
 async function generate(){await work(async()=>{setResult(null);setEditDecisions({});const data=await request('/career-advice',new URLSearchParams({mode:page,resumeId,jobId,question}));setResult(data.result);setContextOpen(false);setTailorView("draft");setAnsweredQuestion(question);setDraft(data.original||'');setGuidanceRevision(v=>v+1);setNotice({message:'Analysis saved to your workspace.'});});}
 function download(){const url=URL.createObjectURL(new Blob([draft],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(version.trim()||'tailored-resume')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <><PageHeading title={careerTitles[page]} action={page==="tracker"?<Button icon="plus" onClick={()=>{document.querySelector(".tracker-editor")?.scrollIntoView({block:"start"});document.getElementById("career-job")?.focus({preventScroll:true});}}>Update application</Button>:null}>{careerDescriptions[page]}</PageHeading><Notice notice={notice}/>
 {page==='profile'&&<div className="profile-workspace"><Section className="profile-extract" title="Profile extraction" subtitle="Review the extracted facts before saving." icon="document"><div className="form-stack">{resumeSelect}<Button disabled={!resumeId||busy||savedUnavailable} onClick={()=>work(async()=>{const data=await request('/career-profile',new URLSearchParams({saved:resumeId}));setProfileDirty(true);setProfile(data.entries.map(e=>e.category.toUpperCase()+': '+e.label+'\nEvidence: '+e.evidence).join('\n\n'));setNotice({message:'Extracted draft. Review and add your preferences before saving.'});})}>{busy?'Working…':'Extract profile'}</Button><LinkButton page="analysis">Add a resume</LinkButton><p className="method-note">Resume content is sent to your configured AI provider when you request extraction or analysis.</p></div></Section><Section className="profile-editor" title="Verified profile" subtitle="Edit skills, experience, education, career interests, preferred locations and target roles."><div className="form-stack"><label htmlFor="profile-content">Your professional information</label>{savedUnavailable&&savedStatus}<textarea id="profile-content" rows={18} disabled={savedUnavailable||busy} value={profile} onChange={e=>{setProfile(e.target.value);setProfileDirty(true);}} maxLength={50000} placeholder="Your skills, projects, achievements, target roles and preferences…"/><Button disabled={busy||savedUnavailable||!profile.trim()} onClick={()=>work(async()=>{await request('/career-profile',new URLSearchParams({profile}));setProfileDirty(false);setNotice({message:'Profile saved.'});})}>Save verified profile</Button></div></Section><aside className="profile-reader"><ProfileSummary profile={profile}/>{!profile.trim()&&<Empty icon="document" title="Your professional record">Extract your resume or enter the facts manually to build a structured preview.</Empty>}</aside></div>}
 {page==='tracker'&&<div className="tracker-workspace"><Section className="tracker-ledger" title="Application pipeline" subtitle="Your tracked opportunities">{savedUnavailable?savedStatus:<><div className="tracker-filters"><Search value={trackerQuery} setValue={setTrackerQuery} placeholder="Search applications"/><label>Stage<select value={trackerStage} onChange={e=>setTrackerStage(e.target.value)}><option value="">All stages</option>{stages.map(stage=><option key={stage}>{stage}</option>)}</select></label><label>Sort by<select value={trackerSort} onChange={e=>setTrackerSort(e.target.value)}><option value="recent">Recently updated</option><option value="deadline">Deadline</option><option value="followup">Follow-up</option></select></label></div><div className="pipeline-summary" role="group" aria-label="Filter applications by stage">{stages.map(stage=><button type="button" key={stage} aria-pressed={trackerStage===stage} onClick={()=>setTrackerStage(trackerStage===stage?"":stage)}><strong>{records?.applications?.filter(a=>a.data.stage===stage).length||0}</strong><small>{stage}</small></button>)}</div>{trackerRows.length?trackerRows.map(({data:a,id})=><article key={id} className="career-list-row"><div><h3>{a.title}</h3><p>{a.company} · {a.stage}</p>{a.deadline&&<small>Deadline {a.deadline} </small>}{a.followup&&<small>Follow-up {a.followup}</small>}{applicationReminders(a).map(reminder=><span key={reminder.key} className={'application-reminder '+(reminder.days<0?'overdue':'upcoming')}>{reminder.label}</span>)}{a.url&&<p><a href={a.url} target="_blank" rel="noreferrer">Original listing ↗</a></p>}</div><Button variant="secondary" onClick={()=>{setJobId(String(a.jobId));requestAnimationFrame(()=>document.querySelector(".tracker-editor")?.scrollIntoView({block:"nearest"}));}}>Edit</Button></article>):<Empty title={records?.applications?.length?"No matching applications":"No tracked applications"}>{records?.applications?.length?"Change your search or stage filter.":"Select a saved job to start tracking it."}</Empty>}</>}</Section><Section className="tracker-editor" title="Update application" icon="briefcase"><fieldset disabled={savedUnavailable||busy} className="form-stack">{jobSelect}<label htmlFor="stage">Stage</label><select id="stage" value={application.stage} onChange={e=>setApplication({...application,stage:e.target.value})}>{stages.map(s=><option key={s}>{s}</option>)}</select><label htmlFor="app-resume">Associated resume</label><select id="app-resume" value={application.resumeId} onChange={e=>setApplication({...application,resumeId:e.target.value})}><option value="">No resume selected</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select><label htmlFor="deadline">Application deadline</label><input id="deadline" type="date" value={application.deadline} onChange={e=>setApplication({...application,deadline:e.target.value})}/><label htmlFor="followup">Follow-up date</label><input id="followup" type="date" value={application.followup} onChange={e=>setApplication({...application,followup:e.target.value})}/><label htmlFor="app-notes">Notes</label><textarea id="app-notes" rows={5} value={application.notes} maxLength={10000} onChange={e=>setApplication({...application,notes:e.target.value})}/><Button disabled={!jobId||busy} onClick={()=>work(async()=>{await request('/career-application',new URLSearchParams({job:jobId,...application}));await reload();setNotice({message:'Application updated.'});})}>Save application</Button></fieldset></Section></div>}
 {['gap','roadmap','interview','copilot','tailor'].includes(page)&&<div className={'guidance-workspace guidance-'+page}><Section className="guidance-setup" title={result&&!contextOpen?"Selected context":"Choose your context"} action={result&&<Button variant="secondary" icon={contextOpen?"minus":"plus"} aria-expanded={contextOpen} aria-controls="guidance-context-form" onClick={()=>setContextOpen(v=>!v)}>{contextOpen?"Hide context":"Change context"}</Button>}>{result&&!contextOpen&&<p className="context-selection"><Icon name="document" size={17}/><span>{workspace?.resumes.find(r=>String(r.id)===resumeId)?.name||"Selected resume"}</span><Icon name="briefcase" size={17}/><span>{workspace?.jobs.find(j=>String(j.id)===jobId)?.title||"Selected opportunity"}</span></p>}<div id="guidance-context-form" className="form-stack" hidden={!contextOpen&&!busy}>{resumeSelect}{jobSelect}{['copilot','interview','tailor'].includes(page)&&<div className="context-question field-pair"><label htmlFor="career-question">{page==='interview'?'Practice answer or request (optional)':page==='copilot'?'Your question':'Focus for tailoring (optional)'}</label><textarea id="career-question" rows={3} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={12000} placeholder={page==='copilot'?'What qualifications am I missing?':'Enter your context…'}/></div>}<Button disabled={!resumeId||!jobId||busy||(page==='copilot'&&!question.trim())} onClick={generate}>{busy?'Analyzing…':page==='copilot'?'Ask copilot':page==='interview'?'Generate practice & feedback':'Generate '+careerTitles[page].toLowerCase()}</Button><p className="method-note">AI uses the selected documents and saved profile. Check all recommendations against the original facts.</p></div></Section><Section className="guidance-result" title={{tailor:"Resume editing workspace",gap:"Capability map",roadmap:"Development pathway",interview:"Practice session",copilot:"Career guidance"}[page]} subtitle={result?"Grounded in your selected documents.":undefined}>{busy?<LoadingStatus>Analyzing your documents…</LoadingStatus>:result?(page==='tailor'?<><div className="service-view-switch" role="group" aria-label="Tailoring view"><button type="button" aria-pressed={tailorView==="draft"} onClick={()=>setTailorView("draft")}>Edit resume</button><button type="button" aria-pressed={tailorView==="suggestions"} onClick={()=>setTailorView("suggestions")}>Suggestions ({result.edits.length})</button></div><div className="tailor-workbench" data-view={tailorView}><div className="form-stack document-editor"><div className="document-edit-heading"><Icon name="document" size={19}/><label htmlFor="draft">Editable resume</label><span>{draft.length.toLocaleString()} characters</span></div><textarea rows={23} id="draft" value={draft} onChange={e=>setDraft(e.target.value)}/><label htmlFor="version-name">Version name</label><input id="version-name" value={version} maxLength={120} onChange={e=>setVersion(e.target.value)}/><Button disabled={!draft.trim()||!version.trim()||busy} onClick={()=>work(async()=>{await request('/career-version',new URLSearchParams({resumeId,name:version,text:draft}));await refresh();setNotice({message:'Resume version saved.'});})}>Save version</Button><Button variant="secondary" disabled={!draft} onClick={download}>Export text</Button></div><div className="tailoring-review"><h3>Suggested revisions</h3><p className="muted">Review changes individually against the original.</p>{result.edits.map((edit,i)=><TailorEdit key={i} index={i} edit={edit} draft={draft} setDraft={setDraft} savedDecision={editDecisions[i]} onDecisionChange={value=>setEditDecisions(previous=>({...previous,[i]:value}))} onLocate={quote=>{setTailorView("draft");requestAnimationFrame(()=>{const editor=document.getElementById("draft"),match=locatePassage(draft,quote);if(editor&&match){editor.focus();editor.setSelectionRange(match.start,match.end);editor.scrollIntoView({block:"nearest"});}});}}/>)}</div></div></>:<GuidanceItems page={page} items={result.items} question={answeredQuestion}/>):<GuidanceContext workspace={workspace} resumeId={resumeId} jobId={jobId}/>}
 {page!=='tailor'&&<PreviousSessions page={page} request={request} revision={guidanceRevision} onChoose={a=>{setResult(a.data.result);setContextOpen(false);setResumeId(String(a.data.resumeId));setJobId(String(a.data.jobId));setQuestion(a.data.question||'');setAnsweredQuestion(a.data.question||'');}} disabled={busy}/>}</Section></div>}
 {page==='settings'&&<DataExport request={request}/>}
 {page==='settings'&&<AccountUsername username={username} request={request} onChange={onUsernameChange}/>}
 {page==='settings'&&<Section title="Delete career data" subtitle="This removes saved documents, reports, applications, profile, analyses and AI cache from your account." icon="shield"><div className="form-stack"><p>This action is permanent. Choose career data only or delete your sign-in account as well.</p><label htmlFor="delete-confirm">Type DELETE to confirm</label><input id="delete-confirm" value={confirm} onChange={e=>setConfirm(e.target.value)}/><Button variant="secondary" disabled={confirm!=='DELETE'||busy} onClick={()=>work(async()=>{await request('/career-delete',new URLSearchParams({confirmation:confirm}));window.dispatchEvent(new Event('session-ended'));})}>Delete all career data</Button><Button variant="secondary" disabled={confirm!=='DELETE'||busy} onClick={()=>work(async()=>{await request('/career-account-delete',new URLSearchParams({confirmation:confirm}));window.dispatchEvent(new Event('session-ended'));})}>Delete account and data</Button></div></Section>}
 </>;
}


function PreviousSessions({page,request,revision,onChoose,disabled}){
 const [requested,setRequested]=useState(false),[rows,setRows]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
   if(!requested)return;
   let active=true;
   setError('');
   request('/career?advice').then(data=>{
     if(!Array.isArray(data?.advice))throw new Error('Saved sessions were incomplete. Please retry.');
     if(active)setRows(data.advice.filter(a=>a.data.mode===page));
   }).catch(e=>{if(active)setError(e.message);});
   return()=>{active=false;};
 },[requested,revision,attempt,page,request]);
 return <details className="saved-guidance" onToggle={e=>{if(e.currentTarget.open)setRequested(true);}}>
   <summary>Previous sessions</summary>
   {requested&&(error?<><Notice notice={{error:true,message:error}}/><Button variant="secondary" onClick={()=>setAttempt(v=>v+1)}>Retry</Button></>:rows===null?<LoadingStatus>Loading saved sessions…</LoadingStatus>:rows.length?rows.map(a=><button key={a.id} className="history-guidance" disabled={disabled} onClick={()=>onChoose(a)}>{new Date(a.updatedAt).toLocaleString()} — {a.data.question||careerTitles[page]}</button>):<p className="muted saved-guidance-empty">No previous sessions for this tool yet.</p>)}
 </details>;
}

function CareerOverview({records,error}){
 const applications=records?.applications||[], recent=records?.matches?.[0]?.data?.matches||[], priorities=recent.flatMap(m=>m.intelligence?.requirements?.filter(r=>r.priority==='required'&&r.status!=='exact').map(r=>({...r,job:m.title}))||[]).slice(0,5);
 const stages=['Saved','Preparing','Applied','Interview Scheduled','Offer Received','Rejected','Withdrawn'];
 return <div className="overview-grid career-overview"><Section title="Priority improvements" subtitle="Mandatory qualifications to review in your latest analysis" icon="target" action={<a className="text-link" href="#gap">Explore gaps <Icon name="arrow" size={15}/></a>}>{error?<Notice notice={{error:true,message:error}}/>:!records?<LoadingStatus>Loading improvement priorities…</LoadingStatus>:priorities.length?priorities.map((p,i)=><article className="career-list-row" key={i}><span className="priority-icon"><Icon name="alert" size={18}/></span><div><h3>{p.label}</h3><p>{p.job} · {p.status==='unverified'?'Not evidenced':p.status}</p><small>{p.nextStep}</small></div></article>):<Empty title="No current priorities" icon="target">Run a job match to identify requirements to review.</Empty>}</Section><Section title="Application progress" icon="briefcase" action={<a className="text-link" href="#tracker">View tracker <Icon name="arrow" size={15}/></a>}>{error?<Notice notice={{error:true,message:error}}/>:!records?<LoadingStatus>Loading application progress…</LoadingStatus>:applications.length?<div className="pipeline-bars">{stages.map(stage=>{const count=applications.filter(a=>a.data.stage===stage).length;return <div key={stage}><span>{stage}</span><progress max={applications.length} value={count} aria-label={stage+' applications'}/><strong>{count}</strong></div>;})}</div>:<Empty title="Your pipeline is empty" icon="briefcase">Track a saved job to keep follow-ups organized.</Empty>}</Section></div>;
}

function EvidenceHistory({request,onMutation,onContinue}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(null);
 async function load(){try{const d=await request('/career?matches');if(!Array.isArray(d?.matches))throw new Error('Saved reports were incomplete. Please retry.');setRows(d.matches);setError('');}catch(e){setError(e.message);}}
 useEffect(()=>{void load();},[request]);
 return <Section title="Detailed analysis archive" subtitle="Revisit the original requirement evidence and recommendations">{error?<Notice notice={{error:true,message:error}}/>:!rows?<LoadingStatus>Loading saved evidence reports…</LoadingStatus>:!rows.length?<Empty title="No evidence reports yet">New job matches will appear here.</Empty>:rows.map(({id,data,updatedAt})=><article key={id} className="career-list-row"><div><h3>{data.name}</h3><p>{data.matches.length} {data.matches.length===1?'job':'jobs'} · {new Date(updatedAt).toLocaleString()}</p></div><Button variant="secondary" onClick={()=>setSelected(selected?.id===id?null:{id,data})}>{selected?.id===id?'Close report':'Open report'}</Button><RecordActions request={request} endpoint="/analysis-delete" kind="match" id={id} label="saved analysis" description="Remove this evidence report and linked history entries. Historical summaries created before linkage may remain separately." onChange={async()=>{setSelected(null);await load();await onMutation();}}/></article>)}{selected&&<div>{selected.data.matches.map(match=><Section key={match.jobId} title={match.title} subtitle={match.company}><EvidenceMatch match={match} score={scoreValue(match)} resumeId={selected.data.resumeId} request={request} full onContinue={onContinue}/></Section>)}</div>}</Section>;
}


function AtsScore({report}){
 const tone=report.score===null?'neutral':report.score>=80?'success':report.score>=50?'warning':'danger';
 return <div className="ats-score-panel">
   <div className={'ats-gauge '+tone} role="img" aria-label={(report.source==='text'?'Text readiness estimate: ':'ATS readiness estimate: ')+(report.score===null?'Unavailable':report.score+' out of 100')}>
     <svg viewBox="0 0 140 140" aria-hidden="true"><circle className="ats-gauge-track" cx="70" cy="70" r="60"/><circle className="ats-gauge-fill" cx="70" cy="70" r="60" pathLength="100" strokeDasharray={(report.score??0)+' 100'} transform="rotate(-90 70 70)"/></svg>
     <div><strong>{report.score??'—'}</strong><span>/ 100</span></div>
   </div>
   <div className="ats-score-copy"><h3>{report.source==='text'?'Text readiness estimate':'ATS readiness estimate'}</h3><p>{report.earned} of {report.assessed} assessed points earned.</p>
    <div className="ats-coverage"><span>Check coverage</span><strong>{report.assessed}%</strong></div><progress aria-label="Check coverage" className="ats-coverage-bar" max={report.total} value={report.assessed}/>
    <small>{report.source==='text'?'Original layout cannot be inspected from text alone. Upload the original file to assess formatting.':report.assessed<report.total?'Some checks cannot be verified for this document format.':'All heuristic criteria could be checked for this document.'}</small>
   </div>
 </div>;
}
function AtsPage({request,workspace,initialSaved,selectionRevision}){
 const [mode,setMode]=useState(initialSaved?'saved':'file'),[saved,setSaved]=useState(initialSaved||''),[file,setFile]=useState(null),[text,setText]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null),[report,setReport]=useState(null),[archive,setArchive]=useState(null),[archiveError,setArchiveError]=useState(''),[filter,setFilter]=useState('all'),[category,setCategory]=useState('all'),[drag,setDrag]=useState(false),[atsView,setAtsView]=useState('input');
 const input=useRef(null),reportRef=useRef(null);
 useEffect(()=>{if(initialSaved){setMode('saved');setSaved(initialSaved);setReport(null);setNotice(null);setAtsView('input');}},[initialSaved,selectionRevision]);
 async function loadArchive(){try{const data=await request('/career?ats');if(!Array.isArray(data?.ats))throw new Error('ATS history was incomplete. Please retry.');setArchive(data.ats);setArchiveError('');}catch(e){setArchiveError(e.message);}}
 useEffect(()=>{void loadArchive();},[request]);
 function choose(f){
   if(!f)return;
   if(!/\.(pdf|docx)$/i.test(f.name)||f.size===0||f.size>5*1024*1024){setFile(null);setNotice({error:true,message:'Choose a non-empty PDF or DOCX file up to 5 MB.'});if(input.current)input.current.value='';return;}
   setFile(f);setNotice(null);setReport(null);
 }
 function changeMode(value){setMode(value);setNotice(null);setReport(null);}
 async function submit(e){
   e.preventDefault();if(busy)return;
   setBusy(true);setReport(null);setNotice(null);setFilter('all');setCategory('all');
   try{
     const result=mode==='file'?await request('/ats-file?'+file.name.split('.').pop().toLowerCase(),file):await request('/ats-text',new URLSearchParams(mode==='saved'?{saved}:{text}));
     setReport(result);setAtsView('report');void loadArchive();
     if(window.innerWidth<950)requestAnimationFrame(()=>reportRef.current?.scrollIntoView({block:'start',behavior:'instant'}));
   }catch(error){setNotice({error:true,message:error.message});}finally{setBusy(false);}
 }
 function exportReport(){
   if(!report)return;
   const body=atsReportText(report);
   const url=URL.createObjectURL(new Blob([body],{type:'text/plain'}));const link=document.createElement('a');link.href=url;link.download='ats-readiness-report.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
 }
 const checks=report?.checks||[],groups=atsCategories(checks),visible=filterAtsChecks(checks,filter).filter(c=>category==='all'||c.group===category);
 const counts=Object.fromEntries(Object.keys(atsStatus).map(s=>[s,checks.filter(c=>c.status===s).length]));
 const canRun=mode==='file'?Boolean(file):mode==='saved'?Boolean(saved):Boolean(text.trim());
 return <><PageHeading title="ATS readiness" action={<LinkButton page="analysis" icon="target">Job compatibility</LinkButton>}>Inspect how readable your resume is to automated parsers, before you apply. Separate from job-specific matching.</PageHeading>
  {report&&<div className="service-view-switch" role="group" aria-label="ATS workspace view"><button type="button" aria-pressed={atsView==="input"} onClick={()=>setAtsView("input")}>Check a resume</button><button type="button" aria-pressed={atsView==="report"} onClick={()=>setAtsView("report")}>Readiness report</button></div>}<div className={"ats-layout "+(report?"has-report":"")} data-view={atsView}><div className="ats-input-column">
   <Section title="Check a resume" subtitle="Upload the original file for the most complete assessment." icon="document">
    <form className="form-stack" onSubmit={submit}>
     <div className="ats-tabs" role="group" aria-label="Resume source">{[['file','Upload'],['saved','Saved text'],['text','Paste text']].map(([value,label])=><button type="button" className={mode===value?'active':''} aria-pressed={mode===value} disabled={busy} onClick={()=>changeMode(value)} key={value}>{label}</button>)}</div>
     {mode==='file'?<div className={'ats-dropzone '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(!busy)choose(e.dataTransfer.files[0]);}}>
      <Icon name="upload" size={27}/><strong>{file?file.name:'Drop your resume here'}</strong><small>{file?Math.max(1,Math.round(file.size/1024))+' KB · ready to inspect':'PDF or DOCX · up to 5 MB'}</small><label htmlFor="ats-file" className="btn secondary">{file?'Change document':'Choose document'}</label><input className="sr-only" ref={input} id="ats-file" type="file" accept=".pdf,.docx" disabled={busy} onChange={e=>choose(e.target.files[0])}/>
     </div>:mode==='saved'?<><label htmlFor="ats-saved">Saved resume</label><select id="ats-saved" value={saved} disabled={busy} onChange={e=>{setSaved(e.target.value);setReport(null);}}><option value="">Choose a saved resume</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select><p className="method-note">Saved resumes contain extracted text, not original formatting. Only text checks are available.</p></>:<><label htmlFor="ats-paste">Resume text</label><textarea id="ats-paste" rows={10} maxLength={100000} value={text} disabled={busy} onChange={e=>{setText(e.target.value);setReport(null);}} placeholder="Paste the text of your resume."/><p className="method-note">Layout, font and file readability cannot be assessed from pasted text.</p></>}
     <Button type="submit" className="wide-btn" icon="shield" disabled={!canRun||busy}>{busy?'Inspecting document…':'Run readiness check'}</Button>
    </form><Notice notice={notice}/>
    <p className="ats-privacy"><Icon name="shield" size={15}/> No AI provider is used. Diagnostic results are saved privately; new uploads and pasted text are not retained in the report archive.</p>
   </Section>
   <Section className="ats-recent" title="Recent checks" subtitle="Your private diagnostic history." icon="history" action={<Button variant="secondary" onClick={loadArchive}>Refresh</Button>}>
    {archiveError?<Notice notice={{error:true,message:archiveError}}/>:archive===null?<LoadingStatus>Loading recent checks…</LoadingStatus>:archive.length===0?<Empty title="No readiness checks yet" icon="shield">Your results will appear here after a scan.</Empty>:<div className="ats-archive">{archive.slice(0,10).map(row=><button key={row.id} className={'ats-archive-row '+(report?.id===row.id?'selected':'')} aria-pressed={report?.id===row.id} onClick={()=>{setReport({...row.data,id:row.id});setAtsView('report');setFilter('all');setCategory('all');setNotice(null);}} disabled={busy}><div><strong>{row.data.label}</strong><small>{row.data.source.toUpperCase()} · {row.data.assessed}% coverage · {new Date(row.updatedAt).toLocaleDateString()}</small></div><b>{row.data.score??'—'}</b><Icon name="chevron" size={16}/></button>)}</div>}
   </Section>
  </div><div className="ats-results" ref={reportRef}>
   {busy?<Section title="Inspecting your resume" icon="scan"><div role="status" className="ats-loading"><span className="spinner"/> Reading document structure and text…</div></Section>:!report?<Section title="Document readiness report" icon="shield"><Empty title="See your resume through a parser's eyes" icon="scan">Run a readiness check to see document parsing, contact details, headings, formatting risks and suggested fixes.</Empty><div className="ats-empty-list">{['Selectable text and character integrity','Recognizable headings and contact details','Tables, columns and text boxes','Font sizes and unverified checks'].map(label=><div key={label}><Icon name="check" size={16}/>{label}</div>)}</div></Section>:<>
    <Section className="ats-report-summary" title={report.label} subtitle={report.source==='text'?'Text-only assessment':'Original '+report.source.toUpperCase()+' document assessment'} icon="shield" action={<div className="report-toolbar"><Button variant="secondary" icon="download" onClick={exportReport}>Export</Button>{report.id&&<RecordActions request={request} endpoint="/analysis-delete" kind="ats" id={report.id} label="ATS report" onChange={async()=>{setReport(null);setAtsView("input");await loadArchive();}}/>}</div>}><AtsScore report={report}/><div className="ats-status-line">{Object.entries(atsStatus).map(([key,label])=><div key={key}><span className={'ats-dot '+key}/><strong>{counts[key]}</strong><small>{label}</small></div>)}</div><p className="method-note">{report.caveat}</p></Section>
    <Section className="ats-breakdown" title="Category breakdown" subtitle="Earned points / assessed points; unchecked weight is excluded.">{report.fonts?.length>0&&<p className="method-note">Observed font names: {report.fonts.join(", ")}. Font names alone do not determine ATS compatibility.</p>}{groups.map(({group,total,assessed,earned})=>{return <button type="button" className="ats-category" key={group} aria-pressed={category===group} onClick={()=>setCategory(v=>v===group?"all":group)}><div><strong>{group}</strong><small>{assessed===0?'Not checked':earned+' / '+assessed+' pts'} · {assessed}/{total} weight checked</small></div><progress aria-label={group+' earned points out of available weight'} max={total} value={earned}/></button>;})}</Section>
    <Section className="ats-findings" title="Findings and fixes" subtitle="Issues first, then checks that passed or could not be verified." action={<select aria-label="Filter readiness findings" className="ats-filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All checks</option><option value="attention">Needs attention</option><option value="unknown">Not checked</option></select>}>
      {category!=="all"&&<div className="active-finding-filter"><span>Showing {category}</span><button className="text-link" type="button" onClick={()=>setCategory("all")}>Clear category</button></div>}<DiagnosticFindings rows={visible} labels={atsStatus}/>
    </Section>
    <Section className="ats-document" title="Extracted text" subtitle="Review the parse order and check whether essential information is present." icon="document"><p className="method-note">{report.words} extracted words{report.sections.length?' · '+report.sections.join(', '):''}</p>{report.preview!==undefined?(report.preview?<DocumentPreview text={report.preview}/>:<Empty title="No selectable text" icon="alert">Export a text-based version of the document.</Empty>):<Empty title="Text is not retained in scan history" icon="document">Run the check again to inspect the original extracted text.</Empty>}</Section>
   </>}
  </div></div></>;
}
