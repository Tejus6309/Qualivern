// Optional automated checks using only Node's built-in modules and the project's JDK.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { detectCandidateName, detectJobDetails } from '../web/src/document-details.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const extension = process.platform === 'win32' ? '.exe' : '';
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java' + extension) : 'java';
const javac = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'javac' + extension) : 'javac';
// The integration suite must never target a user's cloud database.
const testHost = process.env.SUPABASE_TEST_DB_HOST ?? '127.0.0.1';
if (!['127.0.0.1', 'localhost'].includes(testHost) || !process.env.SUPABASE_TEST_DB_PASSWORD) {
  throw new Error('Integration tests require a dedicated LOCAL PostgreSQL test server and SUPABASE_TEST_DB_PASSWORD.');
}
const temp = mkdtempSync(join(tmpdir(), 'resume-postgres-test-'));
const classes = join(temp, 'out');
const cp = [classes, join(root, 'lib', '*')].join(delimiter);
const database = 'resume_test_' + randomUUID().replaceAll('-', '');
const testEnv = {
  ...process.env,
  SUPABASE_DB_HOST: testHost,
  SUPABASE_DB_PORT: process.env.SUPABASE_TEST_DB_PORT ?? '5432',
  SUPABASE_DB_NAME: process.env.SUPABASE_TEST_DB_NAME ?? 'postgres',
  SUPABASE_DB_USER: process.env.SUPABASE_TEST_DB_USER ?? 'postgres',
  SUPABASE_DB_PASSWORD: process.env.SUPABASE_TEST_DB_PASSWORD,
  SUPABASE_DB_SSL_MODE: 'disable',
  SUPABASE_DB_SSL_ROOT_CERT: '',
  SUPABASE_DB_SCHEMA: database, CAREER_AI_KEY: ""
};
let databaseCreated = false;
let server;
let checks = 0;
function check(name, condition) {
  assert.ok(condition, name);
  console.log('PASS ' + (++checks) + ' ' + name);
}
// Fetch implementations may rewrite Host to the URL's authority. Use Node's
// HTTP client so the security probe actually sends the intended header.
function requestStatus(url, options) {
  return new Promise((resolve, reject) => {
    const req = request(url, options, response => {
      response.resume();
      response.once('end', () => resolve(response.statusCode));
      response.once('error', reject);
    });
    req.setTimeout(15000, () => req.destroy(new Error('HTTP probe timed out')));
    req.once('error', reject);
    req.end();
  });
}
async function start() {
  server = spawn(java, ['-cp', cp, 'WebMain', '0', join(root, 'web')], {
    cwd: temp, env: testEnv,
  });
  let output = '';
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { server.kill(); reject(new Error('Server startup timed out')); }, 15000);
    server.stdout.on('data', bytes => {
      output += bytes;
      const address = output.match(/Open (http:\/\/127\.0\.0\.1:\d+)/);
      if (address) { clearTimeout(timer); resolve(address[1]); }
    });
    server.stderr.on('data', bytes => process.stderr.write(bytes));
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited: ' + code)); });
  });
}
function databaseSetup(action) {
  const result = spawnSync(java, ['-cp', cp, 'DatabaseTestSetup', action, database],
    { cwd: temp, env: testEnv, encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr || String(result.error));
  return result.stdout.trim();
}
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const done = once(server, 'exit');
    server.kill();
    await done;
  }
}
try {
  assert.deepEqual(detectJobDetails('JOB DESCRIPTION\n\nFrontend Developer\nHarbor Dispatch / Product engineering / Full-time, remote\nThe role\nBuild tools.'), {
    title: 'Frontend Developer',
    company: 'Harbor Dispatch',
  });
  assert.deepEqual(detectJobDetails('Position: Product Owner\r\nEmployer: Example & Co.'), {
    title: 'Product Owner',
    company: 'Example & Co.',
  });
  assert.deepEqual(detectJobDetails('Data Analyst at Acme\nResponsibilities\nAnalyze data.'), {
    title: 'Data Analyst',
    company: 'Acme',
  });
  assert.deepEqual(detectJobDetails('Frontend Developer\nRemote\nRequired skills\nJavaScript'), {
    title: 'Frontend Developer',
    company: '',
  });
  assert.equal(detectCandidateName('RESUME\n\nRen\nFrontend Developer / Pune / ren@example.com\nProfile'), 'Ren');
  assert.equal(detectCandidateName('Candidate name: Élodie O’Neil\nSkills\nReact'), 'Élodie O’Neil');
  assert.equal(detectCandidateName('Frontend Developer\ncontact@example.com\nExperience\nAnother Person'), '');
  check('Upload details use document headers and keep uncertain fields empty', true);

  const compilation = spawnSync(javac, ['--release', '17', '-encoding', 'UTF-8',
    '-cp', join(root, 'lib', '*'), '-d', classes,
    ...readdirSync(join(root, 'src')).filter(n => n.endsWith('.java')).map(n => join(root, 'src', n)),
    join(root, 'tests', 'DatabaseTestSetup.java')],
    { encoding: 'utf8', timeout: 30000 });
  assert.equal(compilation.status, 0, compilation.stderr || String(compilation.error));
  check('Java compilation', true);
  databaseSetup('create');
  databaseCreated = true;
  check('PostgreSQL JDBC connection and isolated schema created', true);
  let base = await start();
  const health = await fetch(base + '/healthz');
  check('Unauthenticated health probe succeeds', health.status === 200 && (await health.json()).status === 'ok');
  check('Unique usernames, legacy fallback, and username changes preserve the authenticated owner', databaseSetup('usernames') === 'true');
  const invalidHost = await requestStatus(base + '/healthz', {headers: {Host: 'evil.example'}});
  check('Unconfigured Host rejected (HTTP ' + invalidHost + ')', invalidHost === 403);
  const crossOrigin = await requestStatus(base + '/login', {method:'POST', headers:{Origin:'https://evil.example','X-Resume-Matcher':'1'}});
  check('Cross-origin POST rejected (HTTP ' + crossOrigin + ')', crossOrigin === 403);
  let cookie = '';
  async function api(path, form, raw) {
    const headers = { Cookie: cookie, 'X-Resume-Matcher': '1' };
    const signal = AbortSignal.timeout(15000);
    const response = await fetch(base + path, form === undefined ? { headers, signal }
      : { method: 'POST', headers, signal, body: raw ? form : new URLSearchParams(form) });
    const newCookie = response.headers.get('set-cookie');
    if (newCookie) cookie = newCookie.split(';')[0];
    const text = await response.text();
    return { status: response.status, text, data: response.headers.get('content-type')?.startsWith('application/json') ? JSON.parse(text) : null };
  }
  check('Application module served', (await api('/app.js')).status === 200);
  check('Lazy workspace module served', (await api('/workspace.js')).status === 200);
  check('React runtime served', (await api('/react-runtime.js')).status === 200);
  const home=await fetch(base+'/');
  check('Public homepage contains prerendered product content',home.status===200&&(await home.text()).includes('Fictional data'));
  for(const slug of ['demo','ats-checker','resume-analyzer','job-match','resume-tailoring','skill-gap-analysis','interview-preparation','career-roadmap','privacy','terms','support','methodology']){
    const page=await fetch(base+'/'+slug);const html=await page.text();
    check('Indexable public page: '+slug,page.status===200&&html.includes('rel="canonical"')&&html.includes('<h1>'));
  }
  const sitemap=await fetch(base+'/sitemap.xml');
  check('Sitemap lists public career tools',sitemap.status===200&&(await sitemap.text()).includes('/career-roadmap'));
  check('Recovery safely requires configured auth in isolated local test mode',(await api('/auth-recover',{email:'test@example.invalid'})).status===503);
  const hero = await fetch(base + '/qualivern-hero.jpg');
  check('Public landing photograph served as JPEG without authentication', hero.status === 200 && hero.headers.get('content-type') === 'image/jpeg' && (await hero.arrayBuffer()).byteLength > 1000);
  const missingPage = await fetch(base + '/nonexistent-page', {headers:{Accept:'text/html'}});
  check('Unknown browser location serves branded 404 shell', missingPage.status === 404 && (await missingPage.text()).includes('Qualivern'));
  check('Anonymous workspace rejected', (await api('/workspace')).status === 401);
  check('Anonymous username update rejected', (await api('/account-username',{username:'new-name'})).status === 401);
  check('Anonymous ATS access rejected', (await api('/ats-text',{text:'Sample'})).status === 401);
  check('Anonymous data export rejected',(await api('/career-export')).status===401);
  check('Anonymous resume deletion rejected',(await api('/resume-delete',{id:'1',confirmation:'DELETE'})).status===401);
  check('Anonymous job submission rejected', (await api('/jobs', { title: 'Unauthorized', company: 'Demo', description: 'Java' })).status === 401);
  check('Short password rejected', (await api('/register', { username: 'tester', password: 'short' })).status === 400);
  const credentials = { username: 'tester', password: 'LocalTest123!' };
  check('Registration works', (await api('/register', credentials)).data.username === 'tester');
  check('Duplicate registration rejected', (await api('/register', credentials)).status === 400);
  check('Empty workspace', (await api('/workspace')).data.jobs.length === 0);
  const noJob = await api('/match', { name: 'Sample Candidate', resume: 'Java', save: 'yes' });
  check('Comparison without jobs explains how to proceed', noJob.status === 400
    && noJob.text === 'Add a job before comparing your resume.');
  check('Blocked comparison creates no resume or history', (await api('/workspace')).data.resumes.length === 0
    && (await api('/history')).data.length === 0);
  check('Empty job rejected', (await api('/jobs', { title: '', company: 'Demo', description: 'Java' })).status === 400);
  check('Overlong job title rejected', (await api('/jobs', { title: 'x'.repeat(121), company: 'Demo', description: 'Java' })).status === 400);
  check('Malformed form rejected', (await api('/jobs', 'title=%GG&company=Demo&description=Java', true)).status === 400);
  check('Duplicate form fields rejected', (await api('/jobs', 'title=One&title=Two&company=Demo&description=Java', true)).status === 400);
  for (const [title, description] of [['Java Developer', 'Java SQL Git'], ['Web Developer', 'React JavaScript'], ['Unlisted skills', 'astronomy']]) {
    assert.equal((await api('/jobs', { title, company: 'Demo Company', description })).status, 200);
  }
  check('Jobs returned from backend', (await api('/workspace')).data.jobs.length === 3);
  check('Missing resume rejected', (await api('/match', { name: 'Test', resume: '' })).status === 400);
  check('Invalid save option rejected', (await api('/match', { name: 'Test', resume: 'Java', save: 'invalid' })).status === 400);
  const saved = await api('/resume-save', { name: 'Sample Candidate', resume: 'Java Git', save: 'yes' });
  check('Resume can be saved independently of AI', saved.status === 200 && saved.data.id > 0);
  const result = {resumeId:saved.data.id};
  const atsText = await api('/ats-text', { saved: String(result.resumeId) });
  check('Saved resume ATS check has text-only coverage', atsText.status===200 && atsText.data.source==='text' && atsText.data.assessed===44);
  const atsPdf = await api('/ats-file?pdf',readFileSync(join(root,'tests','fixtures','sample.pdf')),true);
  check('ATS PDF uploads are actually inspected',atsPdf.status===200 && atsPdf.data.source==='pdf' && atsPdf.data.assessed>44 && typeof atsPdf.data.preview==='string');
  const atsHistory=(await api('/career?ats')).data.ats;
  check('ATS reports persist privately without raw text preview',atsHistory.length===2 && atsHistory.every(r=>r.data.preview===undefined));
  check('Invalid ATS upload rejected',(await api('/ats-file?docx',Buffer.from('not a docx'),true)).status===422);
    const unavailable = await api('/match', { saved: String(result.resumeId), job:'1' });
  check('Unconfigured AI cannot fabricate a match', unavailable.status===400 && unavailable.text.includes('AI is not configured'));
  check('No fabricated records created', (await api('/history')).data.length===0);
  check('Invalid job rejected', (await api('/match', { saved: '1', job: '999' })).status === 400);
  check('Invalid saved resume rejected', (await api('/match', { saved: '999' })).status === 400);
  check('Noncanonical and negative IDs rejected', (await api('/match', { saved: '01', job: '1' })).status === 400
    && (await api('/match', { saved: '1', job: '-1' })).status === 400);
  check('Unsupported listing gives manual fallback', (await api('/job-import',{url:'https://www.linkedin.com/jobs/view/123'})).status===400);
  check('Hostile source link rejected', (await api('/jobs',{title:'Unsafe',company:'Demo',description:'Job description',url:'javascript:alert(1)'})).status===400);
  check('Verified profile persisted', (await api('/career-profile',{profile:'My verified experience'})).status===200);
  check('Application is tracked', (await api('/career-application',{job:'1',stage:'Applied',notes:'Follow up',deadline:'2027-01-01',resumeId:String(result.resumeId)})).status===200);
  check('Invalid tracker stage rejected', (await api('/career-application',{job:'1',stage:'Invalid'})).status===400);
  check('Original resume version persisted', (await api('/career-version',{resumeId:String(result.resumeId),name:'Version two',text:'Java and Git experience'})).status===200);
  const career = (await api('/career')).data;
  check('Career records returned', career.profile.length===1 && career.applications.length===1 && career.versions.length===1);
  check('User report saved', (await api('/report',{report:'A verified report'})).status===200 && databaseSetup('report-count')==='1');
  for (const format of ['pdf', 'docx']) {
    const response = await api('/extract?' + format, readFileSync(join(root, 'tests', 'fixtures', 'sample.' + format)), true);
    check(format.toUpperCase() + ' text extraction', response.status === 200 && response.text.trim().length > 0);
    const title = format.toUpperCase() + ' imported job';
    const description = response.text.trim() + '\nRequired skill: Python';
    const saved = await api('/jobs', { title, company: 'Demo', description });
    const jobs = (await api('/workspace')).data.jobs;
    check(title + ' saved after editing', saved.status === 200 && jobs.some(job => job.title === title));
  }
  check('Invalid upload rejected', (await api('/extract?pdf', Buffer.from('not a pdf'), true)).status === 422);
  check('Empty upload rejected', (await api('/extract?docx', Buffer.alloc(0), true)).status === 422);
  await api('/logout', {});
  check('Logout protects history', (await api('/history')).status === 401);
  check('Wrong password rejected', (await api('/login', { ...credentials, password: 'WrongPass123' })).status === 401);
  check('Login works during same backend run', (await api('/login', credentials)).status === 200);
  await stop();
  base = await start();
  check('Unexpired session persists after restart', (await api('/workspace')).status === 200);
  check('Accounts persist after restart', (await api('/login', credentials)).status === 200);
  const persisted = (await api('/workspace')).data;
  check('Jobs and resumes persist after restart', persisted.jobs.length === 5 && persisted.resumes.length === 2);
  check('Profiles, versions and tracker survive restart', (await api('/career')).data.applications[0].data.stage==='Applied' && (await api('/career')).data.versions.length===1);
  check('Reports survive restart', databaseSetup('report-count')==='1');
  check('ATS reports survive restart',(await api('/career?ats')).data.ats.length===2);
  // Verify account isolation, including attempted access by identifier.
  await api('/logout', {});
  check('Second account registers', (await api('/register', { username: 'other', password: 'LocalTest456!' })).status === 200);
  const privateWorkspace = (await api('/workspace')).data;
  check('Another account cannot see existing records', privateWorkspace.resumes.length === 0
    && privateWorkspace.jobs.length === 0 && (await api('/history')).data.length === 0);
  await api('/jobs', { title: 'Private job', company: 'Other', description: 'Java' });
  check('Another account cannot access a saved resume by ID', (await api('/match', { saved: String(result.resumeId) })).status === 400);
  check('Another account cannot access another job by ID', (await api('/match', { name: 'Other', resume: 'Java', job: '1' })).status === 400);
  check('Another account cannot access career records', (await api('/career')).data.profile.length===0 && (await api('/career')).data.applications.length===0);
  check('Another account cannot see ATS reports',(await api('/career?ats')).data.ats.length===0);
  check('Another account cannot run ATS on a private resume',(await api('/ats-text',{saved:String(result.resumeId)})).status===400);
    check('Another account cannot track a private job', (await api('/career-application',{job:'1',stage:'Saved'})).status===400);
  check('Another account cannot version a private resume', (await api('/career-version',{resumeId:String(result.resumeId),name:'Forbidden',text:'Private data'})).status===400);
  check('Another account cannot rename a private resume',(await api('/resume-rename',{id:String(result.resumeId),name:'Forbidden'})).status===400);
  check('Another account cannot delete a private job',(await api('/job-delete',{id:'1',confirmation:'DELETE'})).status===400);
  check('Another account cannot delete a private resume',(await api('/resume-delete',{id:String(result.resumeId),confirmation:'DELETE'})).status===400);
  const otherExport=(await api('/career-export')).data;
  check('Data export excludes foreign data and session/password tables',otherExport.resumes.length===0&&otherExport.jobs.length===1&&!('sessions' in otherExport)&&!('users' in otherExport));
  check('Data deletion requires confirmation', (await api('/career-delete',{confirmation:'NO'})).status===400);
  check('Private user can delete their workspace data', (await api('/career-delete',{confirmation:'DELETE'})).status===200);
  await api('/login',credentials);
  check('Deleting other account data preserves first account', (await api('/career')).data.profile.length===1);
  const exported=(await api('/career-export')).data;
  check('Owner data export contains documents, jobs and private career records',exported.resumes.length===2&&exported.jobs.length===5&&exported.career_records.length>=4);
  check('Rename a saved resume',(await api('/resume-rename',{id:String(result.resumeId),name:'Updated resume'})).status===200&&(await api('/workspace')).data.resumes.some(r=>r.name==='Updated resume'));
  check('Delete ATS report requires confirmation',(await api('/analysis-delete',{kind:'ats',id:atsText.data.id,confirmation:'NO'})).status===400);
  check('Delete an individual ATS report',(await api('/analysis-delete',{kind:'ats',id:atsText.data.id,confirmation:'DELETE'})).status===200&&(await api('/career?ats')).data.ats.length===1);
  check('Delete saved job and linked application',(await api('/job-delete',{id:'1',confirmation:'DELETE'})).status===200&&(await api('/career?applications')).data.applications.length===0&&(await api('/workspace')).data.jobs.length===4);
  check('Delete original resume without removing separately saved version',(await api('/resume-delete',{id:String(result.resumeId),confirmation:'DELETE'})).status===200&&(await api('/workspace')).data.resumes.length===1&&(await api('/career?versions')).data.versions.length===1);
  console.log('All ' + checks + ' checks passed. Test data used an isolated PostgreSQL schema.');
} finally {
  await stop();
  try {
    if (databaseCreated) databaseSetup('drop');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
