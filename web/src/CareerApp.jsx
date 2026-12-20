import { useEffect, useRef, useState } from 'react';
import { detectCandidateName, detectJobDetails } from './document-details.mjs';
import { displayScore, parseHistory, scoreTone, summarize } from './analytics.mjs';
import { atsStatus, filterAtsChecks, atsCategories, atsReportText } from './ats-report.mjs';

export async function apiRequest(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'X-Resume-Matcher': '1' }, body,
  });
  if (!response.ok) {
    if (response.status === 401 && !['/login', '/register'].includes(path)) window.dispatchEvent(new Event('session-ended'));
    const message = await response.text();
    throw new Error(message === 'Could not read or write a local file. Check the project folder.'
      ? 'Could not read or write the requested file. Please try again.' : message || 'The request failed.');
  }
  return response.headers.get('Content-Type')?.startsWith('application/json') ? response.json() : response.text();
}

const navigation = [
  ['overview','Overview','grid'],['profile','My profile','document'],['resumes','My resumes','document'],['ats','ATS readiness','shield'],['analysis','Job match','scan'],
  ['jobs','Job explorer','briefcase'],['comparison','Compare jobs','compare'],['tracker','Application tracker','list'],
  ['gap','Skill gaps','target'],['roadmap','Career roadmap','chart'],['interview','Interview preparation','spark'],['copilot','Career copilot','spark'],['tailor','Resume tailoring','document'],
  ['history','Analysis history','history'],['settings','Settings','shield'],
];
const titles = Object.fromEntries(navigation.map(([key, label]) => [key, label]));
function activePage() {
  const hash = window.location.hash.slice(1);
  return hash === 'workspace' ? 'analysis' : titles[hash] ? hash : 'overview';
}
function go(page) { window.location.hash = page; }
const scoreValue = match => match.progress >= 0 && Number.isFinite(match.progress) ? match.progress : null;
const skillList = values => Array.isArray(values) ? values : [];

function Icon({ name, size = 20, ...props }) {
  const paths = {
    logo: <><path d="M5 19V5h7l7 7v7H5Z M12 5v7h7"/><path d="M8 16h8M8 12h1"/></>,
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>,
    scan: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M6 12h12"/><path d="M9 8h6m-6 8h6"/></>,
    document: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h5"/></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a23 23 0 0 0 18 0M10 13h4"/></>,
    compare: <><path d="M4 7h16M4 17h16M8 3 4 7l4 4m8 2 4 4-4 4"/></>,
    history: <><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2"/></>,
    chart: <><path d="M3 3v18h18M7 15l4-5 4 3 6-7"/><path d="M17 6h4v4"/></>,
    target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
    logout: <><path d="M10 4H5v16h5m-1-8h12m-4-4 4 4-4 4"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    down: <path d="m6 9 6 6 6-6"/>,
    menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
    collapse: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-11-3 3 3 3"/></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
    eyeOff: <><path d="m3 3 18 18M9 6.5a12 12 0 0 1 3-.5c6.5 0 10 6 10 6a16 16 0 0 1-3 3.5M6 8A15 15 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4-.7"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    alert: <><circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    spark: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/></>,
    shield: <><path d="M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6z"/><path d="m9 12 2 2 4-4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></>,
    moon: <path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
    minus: <path d="M5 12h14"/>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.document}</svg>;
}

function Brand({ compact = false }) {
  return <a className="brand" href="#overview" aria-label="Qualivern">
    <span className="brand-symbol"><Icon name="logo" size={25}/></span>
    {!compact && <span className="brand-copy"><strong>Qualivern<i>.</i></strong><small>Career intelligence</small></span>}
  </a>;
}
function Button({ children, icon, variant = 'primary', className = '', ...props }) {
  return <button className={'btn ' + variant + ' ' + className} {...props}>{icon && <Icon name={icon} size={17}/>}<span>{children}</span></button>;
}
function LinkButton({ page, children, icon, variant = 'secondary' }) {
  return <a className={'btn ' + variant} href={'#' + page}>{icon && <Icon name={icon} size={17}/>}<span>{children}</span></a>;
}
function Notice({ notice, id }) {
  if (!notice) return null;
  return <div id={id} className={'notice ' + (notice.error ? 'error' : notice.busy ? 'busy' : 'ok')} role={notice.error ? 'alert' : 'status'}>
    {notice.busy ? <span className="spinner"/> : <Icon name={notice.error ? 'alert' : 'check'} size={17}/>}
    <span>{notice.message}</span>
  </div>;
}
function Empty({ icon = 'document', title, children, action }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} size={26}/></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}
function Card({ title, icon, subtitle, action, children, className = '' }) {
  return <section className={'card ' + className}>
    {title && <div className="card-head"><div className="card-heading">{icon && <span className="heading-icon"><Icon name={icon} size={18}/></span>}<div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</div>}
    {children}
  </section>;
}
function PageHeading({ eyebrow, title, children, action }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{children}</p></div>{action && <div className="heading-actions">{action}</div>}</header>;
}
function Skeleton({ rows = 3 }) {
  return <div className="skeleton-list" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton"/>)}</div>;
}

function getPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function savePreference(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Storage may be blocked. */ }
}
function useTheme() {
  const [theme, setTheme] = useState(() => getPreference('sr-theme') === 'dark' || (!getPreference('sr-theme') && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return [theme, () => { const next = theme === 'dark' ? 'light' : 'dark'; savePreference('sr-theme', next); setTheme(next); }];
}
function ThemeSwitch({ theme, onToggle }) {
  return <button type="button" className="icon-btn theme-toggle" title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={onToggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19}/></button>;
}
function Shell({ username, page, onLogout, signingOut, children, theme, onToggleTheme }) {
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 900px)').matches);
  const [desktopOpen, setDesktopOpen] = useState(() => (getPreference('sr-navigation') || (matchMedia('(min-width: 1440px)').matches ? 'open' : 'closed')) === 'open');
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawer = useRef(null), toggle = useRef(null);
  const open = compact ? mobileOpen : desktopOpen;
  function closeNavigation(restoreFocus = true) {
    if (compact) setMobileOpen(false);
    else { setDesktopOpen(false); savePreference('sr-navigation', 'closed'); }
    if (restoreFocus) requestAnimationFrame(() => toggle.current?.focus());
  }
  function toggleNavigation() {
    if (open) closeNavigation();
    else if (compact) setMobileOpen(true);
    else { setDesktopOpen(true); savePreference('sr-navigation', 'open'); }
  }
  useEffect(() => {
    const query = matchMedia('(max-width: 900px)');
    function resize(event) { setCompact(event.matches); setMobileOpen(false); }
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  useEffect(() => { setMobileOpen(false); }, [page]);
  useEffect(() => {
    if (!open) return;
    if (compact) drawer.current?.querySelector('.drawer-close')?.focus();
    const oldOverflow = document.body.style.overflow;
    if (compact) document.body.style.overflow = 'hidden';
    const handleKey = event => {
      if (event.key === 'Escape') closeNavigation();
      if (compact && event.key === 'Tab' && drawer.current) {
        const items = [...drawer.current.querySelectorAll('button:not([disabled]), a[href]')];
        const first = items[0], last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('keydown', handleKey); if (compact) document.body.style.overflow = oldOverflow; };
  }, [open, compact]);
  const navigate = () => { if (compact) closeNavigation(); };
  return <div className={'shell' + (open ? ' drawer-open' : '') + (compact && open ? ' mobile-open' : '')}>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
    <div className="mobile-overlay" aria-hidden="true" onClick={() => closeNavigation()}/>
    <aside ref={drawer} id="workspace-drawer" className="sidebar" aria-label="Workspace navigation" role={compact && open ? 'dialog' : undefined} aria-modal={compact && open ? true : undefined} inert={!open}>
      <div className="sidebar-brand" onClick={event=>{if(event.target.closest('a'))navigate();}}><Brand/><button type="button" className="icon-btn drawer-close" aria-label="Close navigation" onClick={() => closeNavigation()}><Icon name="close" size={20}/></button></div>
      <nav className="nav" aria-label="Main navigation" onClick={event => { if (event.target.closest('a')) navigate(); }}>
        {[['Workspace',navigation.slice(0,5)],['Job intelligence',navigation.slice(5,8)],['Career development',navigation.slice(8,13)],['Account',navigation.slice(13)]].map(([group,items])=><div key={group}><p className="nav-label">{group}</p>{items.map(([key,label,icon])=><a key={key} href={'#'+key} className={'nav-link '+(page===key?'active':'')} aria-current={page===key?'page':undefined}><Icon name={key==='settings'?'settings':icon} size={18}/><span>{label}</span>{page===key&&<span className="nav-active-mark"/>}</a>)}</div>)}
      </nav>
      <div className="sidebar-bottom"><button className="nav-link logout-link" onClick={onLogout} disabled={signingOut}><Icon name="logout" size={18}/><span>{signingOut ? 'Signing out…' : 'Sign out'}</span></button></div>
    </aside>
    <div className="shell-content" inert={compact && open}>
      <header className="workspace-bar"><div className="workspace-left"><button ref={toggle} type="button" className="icon-btn drawer-toggle" aria-label={open?'Close navigation':'Open navigation'} title={open?'Close navigation':'Open navigation'} aria-expanded={open} aria-controls="workspace-drawer" onClick={toggleNavigation}><Icon name={open?'collapse':'menu'} size={21}/></button><div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={14}/><strong>{titles[page]}</strong></div></div><div className="workspace-actions"><ThemeSwitch theme={theme} onToggle={onToggleTheme}/><a href="#profile" className="workspace-user" title={username} aria-label={'My profile: '+username}><span className="mini-avatar" aria-hidden="true">{username.slice(0,1).toUpperCase()}</span><span>{username}</span></a></div></header>
      <main className="main-content" id="main-content" tabIndex={-1} data-page={page}>{children}</main>
    </div>
  </div>;
}

function AuthShowcase() {
  const [demoScore, setDemoScore] = useState(75);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(max-width: 900px)').matches) return;
    setDemoScore(0);
    let frame, start;
    const animate = now => {
      start ??= now;
      const fraction = Math.min(1, (now-start)/1200);
      setDemoScore(Math.round(75 * (1-Math.pow(1-fraction,3))));
      if (fraction < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <section className="auth-visual" aria-label="Example of resume analysis">
    <div className="visual-grid" aria-hidden="true"/><div className="visual-glow" aria-hidden="true"/>
    <div className="auth-visual-copy"><h1>Turn your experience<br/>into <em>opportunity.</em></h1><p>Understand your resume, find the roles that fit, and take the next step with clarity.</p></div>
    <div className="auth-showcase"><div className="demo-document" aria-hidden="true"><div className="doc-top"><Icon name="document" size={19}/><span>Resume.pdf</span><Icon name="check" size={15}/></div><div className="doc-paper"><div className="doc-avatar">AM</div><strong>Alex Morgan</strong><small>Software developer</small><div className="doc-rule"/><b>Experience</b><i/><i/><i className="short"/><b>Core skills</b><div className="demo-skill-lines"><span>React</span><span>JavaScript</span><span>Git</span></div><b>Education</b><i/><i className="short"/><div className="doc-scan-line"/></div></div>
      <div className="auth-demo"><div className="demo-top"><span><Icon name="scan" size={16}/> Qualification match</span><small>Example report</small></div><div className="demo-role"><div><strong>Frontend developer</strong><small>Role compatibility</small></div><span className="demo-status"><Icon name="check" size={13}/> Complete</span></div>
      <Score value={demoScore}/><div className="demo-data"><div><strong>3</strong><span>Matched skills</span></div><div><strong>1</strong><span>Skill to address</span></div></div><div className="demo-checks"><span><Icon name="check" size={13}/> JavaScript</span><span><Icon name="check" size={13}/> React</span><span><Icon name="check" size={13}/> Git</span><span><Icon name="alert" size={13}/> SQL</span></div>
      <div className="demo-insight"><span className="demo-insight-icon"><Icon name="target" size={20}/></span><div><strong>Next step identified</strong><small>Build evidence of SQL experience</small></div></div></div>
    </div>
  </section>;
}

function Auth({ request, onSuccess, onNotice, notice, theme, onToggleTheme }) {
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [username, setUsername] = useState(''), [loginIdentifier, setLoginIdentifier] = useState('');
  const [usernameTouched,setUsernameTouched]=useState(false);
  const [emailTouched, setEmailTouched] = useState(false), [passwordTouched, setPasswordTouched] = useState(false);
  const identifier=register?username:loginIdentifier;
  const usernameValid=/^[a-zA-Z0-9_.-]{3,32}$/.test(identifier.trim());
  const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const identifierValid=register?usernameValid:usernameValid||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim());
  const usernameError=usernameTouched&&!identifierValid?(register?'Use 3–32 letters, numbers, dots, underscores or hyphens.':'Enter your username or a valid email address.'):'';
  const emailError = register && emailTouched && !emailValid ? 'Enter a valid email address.' : '';
  const passwordError = passwordTouched && password.length < 8 ? 'Enter at least 8 characters.' : '';
  const strength = password.length < 8 ? (password ? 1 : 0) : Math.min(4, 2 + Number(password.length >= 12) + Number(/[A-Z]/.test(password)&&/[a-z]/.test(password)&&/[^a-zA-Z]/.test(password)));
  const switchMode = value => { if(value===register)return; if(value&&loginIdentifier.includes('@'))setEmail(loginIdentifier); if(!value&&username)setLoginIdentifier(username); setRegister(value); setError(null); setVisible(false); setPassword(''); setPasswordTouched(false); setEmailTouched(false); setUsernameTouched(false); onNotice(null); };
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setUsernameTouched(true); setEmailTouched(true); setPasswordTouched(true);
    if (!event.currentTarget.checkValidity() || !identifierValid || (register&&!emailValid)) return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    form.set('username',identifier.trim());
    if(register)form.set('email',email.trim());
    setBusy(true); setError(null); onNotice(null);
    try { const session = await request(register ? '/register' : '/login', form); onSuccess(session.username); }
    catch (e) { setError({ message: e.message, error: !e.message.startsWith("Check your email") }); }
    finally { setBusy(false); }
  }
  return <div className="auth-shell"><section className="auth-form-side">
    <div className="auth-top"><Brand/><ThemeSwitch theme={theme} onToggle={onToggleTheme}/></div>
    <div className="auth-form-wrap"><div className="auth-mode" role="group" aria-label="Authentication"><button type="button" className={!register?'active':''} aria-pressed={!register} disabled={busy} onClick={()=>switchMode(false)}>Sign in</button><button type="button" className={register?'active':''} aria-pressed={register} disabled={busy} onClick={()=>switchMode(true)}>Create account</button></div>
      <div className="auth-form-content" key={register?'register':'login'}><h2>{register ? 'Build your future.' : 'Welcome back.'}</h2><p className="auth-description">{register ? 'Create your account and start making informed career decisions.' : 'Sign in to continue your career journey.'}</p><Notice notice={notice}/>
      <form className="form-stack" onSubmit={submit}>
        <div className="auth-field"><label htmlFor="username">{register?'Username':'Username or email'}</label><input id="username" name="username" type="text" placeholder={register?'e.g. tejuspathania':'Your username or email'} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={register?32:254} required value={identifier} onChange={e=>register?setUsername(e.target.value):setLoginIdentifier(e.target.value)} onBlur={()=>setUsernameTouched(true)} onInvalid={()=>setUsernameTouched(true)} aria-invalid={!!usernameError} aria-describedby={usernameError?'username-error':register?'username-hint':undefined}/>{usernameError?<small id="username-error" className="field-error">{usernameError}</small>:register&&<small id="username-hint" className="field-hint">Choose a unique username for your Qualivern account.</small>}</div>
        {register&&<div className="auth-field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)} onBlur={()=>setEmailTouched(true)} onInvalid={()=>setEmailTouched(true)} aria-invalid={!!emailError} aria-describedby={emailError?'email-error':undefined}/>{emailError&&<small id="email-error" className="field-error">{emailError}</small>}</div>}
        <div className="auth-field"><label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" placeholder="Enter your password" type={visible ? 'text' : 'password'} minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} required value={password} onChange={e=>setPassword(e.target.value)} onBlur={()=>setPasswordTouched(true)} onInvalid={()=>setPasswordTouched(true)} aria-invalid={!!passwordError} aria-describedby={register?'password-strength':passwordError?'password-error':undefined}/><button type="button" className="icon-btn" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><Icon name={visible ? 'eyeOff' : 'eye'} size={19}/></button></div>{passwordError&&<small id="password-error" className="field-error">{passwordError}</small>}</div>
        {register && <div id="password-strength" className={'password-strength strength-'+strength}><div className="strength-bars" aria-hidden="true">{[1,2,3,4].map(n=><span className={n<=strength?'filled':''} key={n}/>)}</div><div className="strength-caption"><span>{['Use at least 8 characters','Too short','Fair strength','Good strength','Strong password'][strength]}</span><span>{strength ? strength+'/4' : ''}</span></div><small className="field-hint">Check your email to confirm your account.</small></div>}
        <Notice notice={error}/><Button type="submit" disabled={busy} className="wide-btn auth-submit" icon={busy ? undefined : 'arrow'}>{busy ? <><span className="spinner"/> Please wait…</> : register ? 'Create account' : 'Sign in'}</Button>
      </form></div>
    </div><div className="auth-bottom"><Icon name="shield" size={15}/> Secure career workspace</div></section><AuthShowcase/></div>;
}

function Score({ value, large = false }) {
  const tone = scoreTone(value);
  const amount = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return <div className={'score-display ' + tone + (large ? ' large' : '')} role="img" aria-label={value === null ? 'Match score not available' : displayScore(value, 2) + ' match score'}>
    <div className="score-line"><strong>{value === null ? 'N/A' : displayScore(value, large ? 2 : 0)}</strong><span>Skill match</span></div>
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
function DocumentPreview({ text, label = 'Extracted resume text' }) {
  const [zoom, setZoom] = useState(100);
  return <div className="preview-workspace"><div className="preview-toolbar"><span><Icon name="document" size={16}/> Extracted text</span><div className="zoom-controls" role="group" aria-label="Document zoom"><button type="button" className="icon-btn" aria-label="Zoom out" disabled={zoom<=80} onClick={()=>setZoom(v=>v-20)}><Icon name="minus" size={16}/></button><button type="button" className="zoom-value" aria-label="Reset zoom" onClick={()=>setZoom(100)}>{zoom}%</button><button type="button" className="icon-btn" aria-label="Zoom in" disabled={zoom>=160} onClick={()=>setZoom(v=>v+20)}><Icon name="plus" size={16}/></button></div></div><div className={'document-preview zoom-'+zoom} tabIndex={0} aria-label={label}>{text}</div></div>;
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
function Metrics({ stats, workspace, history, notice, records, careerError }) {
  const latestAts = records?.ats?.[0]?.data;
  const metrics = [
    ['Resume readiness', latestAts?.score != null ? latestAts.score + '/100' : 'Not checked', 'shield', latestAts ? 'Latest ATS estimate' : 'Run an ATS scan', records, 'ats'],
    ['Average job match', displayScore(stats.average, 1), 'target', 'Across scored comparisons', history, 'history'],
    ['Saved resumes', stats.resumes, 'document', 'Ready to reuse', workspace, 'resumes'],
    ['Tracked applications', records?.applications?.length ?? 0, 'briefcase', 'Your application pipeline', records, 'tracker'],
  ];
  return <div className="metrics-grid">{metrics.map(([label, value, icon, hint, loaded, page], index) => <a href={'#'+page} className={'metric '+(index===0?'metric-emphasis':'')} key={label}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={19}/></span></div>{loaded?<strong className={typeof value==='string'&&value.length>8?'metric-small-value':''}>{value}</strong>:notice?.error||careerError?<strong>—</strong>:<div className="skeleton metric-skeleton"/>}<small>{hint}<Icon name="chevron" size={13}/></small></a>)}</div>;
}

function HistoryTable({ rows, minimal = false }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="table-wrap"><table className="data-table"><thead><tr><th>Candidate / resume</th><th>Job opportunity</th><th>Match</th><th>Date &amp; time</th>{!minimal && <th>Status</th>}<th><span className="sr-only">Details</span></th></tr></thead><tbody>
    {rows.map((row, index) => <HistoryRow key={row.id + ':' + index} row={row} minimal={minimal} expanded={expanded === index} onExpand={() => setExpanded(expanded === index ? null : index)}/>)}
  </tbody></table></div>;
}
function HistoryRow({ row, minimal, expanded, onExpand }) {
  return <><tr><td data-label="Resume"><div className="table-person"><span className="mini-avatar">{row.candidate.slice(0,1).toUpperCase()}</span><strong>{row.candidate}</strong></div></td><td data-label="Opportunity"><strong>{row.title}</strong><small>{row.company || '—'}</small></td><td data-label="Match"><ScoreBadge value={row.score} exact/></td><td data-label="Date"><span>{row.time ? row.time.slice(0,10) : '—'}</span><small>{row.time ? row.time.slice(11) + ' IST' : ''}</small></td>{!minimal && <td data-label="Status"><span className="completed"><Icon name="check" size={13}/> Completed</span></td>}<td data-label="Details"><button className="icon-btn" type="button" title="Analysis details" aria-label={'Details for ' + row.title} aria-expanded={expanded} onClick={onExpand}><Icon name={expanded ? 'down' : 'chevron'} size={17}/></button></td></tr>
    {expanded && <tr className="detail-row"><td colSpan={minimal ? 5 : 6}><div className="history-detail"><div><h4>Matched skills</h4><Skills items={row.matched} type="success"/></div><div><h4>Requirements to review</h4><Skills items={row.missing} type="warning"/></div>{!row.time && <p>{row.raw}</p>}</div></td></tr>}</>;
}
function Overview({ username, workspace, history, notice, retry, newResume, request }) {
  const stats = summarize(workspace, history);
  const [records, setRecords] = useState(null), [careerError, setCareerError] = useState('');
  useEffect(()=>{let alive=true;request('/career?applications,matches,ats').then(data=>{if(alive)setRecords(data);}).catch(e=>{if(alive)setCareerError(e.message);});return()=>{alive=false;};},[request]);
  const displayName = username.includes('@') ? username.split('@')[0].split(/[._-]/)[0] : username.split(' ')[0];
  const greeting = displayName ? displayName.charAt(0).toUpperCase()+displayName.slice(1) : 'there';
  return <><PageHeading title={'Welcome back, '+greeting+'.'} action={<><Button icon="upload" onClick={newResume}>Upload resume</Button><LinkButton page="jobs" icon="plus">Import job</LinkButton></>}>Your career workspace at a glance.</PageHeading>
  <Notice notice={notice}/>{notice?.error && <Button variant="secondary" onClick={retry} icon="history">Retry loading</Button>}
  <Metrics stats={stats} workspace={workspace} history={history} notice={notice} records={records} careerError={careerError}/>
  {workspace && !workspace.resumes.length && <section className="overview-start"><div className="start-copy"><span className="start-label"><Icon name="spark" size={15}/> Get started</span><h2>Make your next move count.</h2><p>Add your first resume, then compare it with a job you want.</p><Button icon="arrow" className="banner-btn" onClick={newResume}>Add your first resume</Button></div><div className="start-steps"><a className="start-step" href="#ats"><span className="step-illustration"><Icon name="shield" size={22}/></span><span><strong>Check document readiness</strong><small>Review structure and ATS parsing risks</small></span><Icon name="chevron" size={17}/></a><a className="start-step" href="#jobs"><span className="step-illustration"><Icon name="briefcase" size={22}/></span><span><strong>Import an opportunity</strong><small>Use a supported listing URL or paste requirements</small></span><Icon name="chevron" size={17}/></a></div></section>}
  <div className="overview-grid"><Card title="Compatibility trend" subtitle="Match scores from your recent comparisons" icon="chart" >{!history && !notice?.error ? <Skeleton/> : <TrendChart rows={stats.trend} average={stats.average}/>}</Card>
    <Card title="Top matched opportunities" subtitle="Highest recorded qualification matches" icon="target" action={<a className="text-link" href="#comparison">Compare <Icon name="arrow" size={15}/></a>}>{!history && !notice?.error ? <Skeleton/> : stats.best.length ? <div className="opportunity-list">{stats.best.map(row => <div className="opportunity" key={row.title + row.company}><span className="opportunity-icon"><Icon name="briefcase" size={19}/></span><div><strong>{row.title}</strong><small>{row.company}</small><Progress value={row.score}/></div><ScoreBadge value={row.score}/></div>)}</div> : <Empty icon="target" title="Discover your best fit" action={<LinkButton page="analysis">Analyze a resume</LinkButton>}>Compare your resume with saved opportunities to see your strongest matches.</Empty>}</Card></div>
  <CareerOverview records={records} error={careerError}/>
  <Card title="Recent analysis activity" subtitle="Latest resume and job comparisons" icon="history" action={<a className="text-link" href="#history">View history <Icon name="arrow" size={16}/></a>}>{!history && !notice?.error ? <Skeleton/> : stats.recent.length ? <HistoryTable rows={stats.recent} minimal/> : <Empty icon="history" title="No analyses yet">Your recent comparisons will appear here.</Empty>}</Card></>;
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
function MatchDetails({ match, resumeId, request, full = false }) {
  const score = scoreValue(match);
  if(match.intelligence) return <EvidenceMatch match={match} score={score} resumeId={resumeId} request={request} full={full}/>;
  return <div className="match-details"><div className="score-summary"><div className="score-summary-main"><span className="eyebrow">Required skill coverage</span><Score value={score} large={full}/></div><div className="coverage-stats"><div><span>Matched</span><strong>{match.matched.length}<small> / {match.requiredCount}</small></strong></div><div><span>Missing</span><strong>{match.missing.length}</strong></div></div><p>{score === null ? 'No recognizable required skills.' : 'Based on recognized skills required for this role.'}</p></div>
    <div className="recommendation"><Icon name="arrow" size={18}/><div><strong>Recommended next step</strong><p>{match.recommendation}</p></div></div>
    <div className="skills-group"><div><h4><span className="skill-dot warning"/> Skills to address <small>{match.missing.length}</small></h4><Skills items={skillList(match.missing)} type="warning"/></div><div><h4><span className="skill-dot success"/> Matching skills <small>{match.matched.length}</small></h4><Skills items={skillList(match.matched)} type="success"/></div></div>
    <p className="method-note">This score compares recognized job skills; it does not assess resume formatting or ATS parsing.</p><ReportActions request={request} match={match} resumeId={resumeId}/></div>;
}
function Results({ data, request, ranked, resultRef, busy }) {
  const [expanded,setExpanded] = useState(null);
  useEffect(()=>{setExpanded(data?.matches?.[0]?.jobId ?? null);},[data]);
  return <div className="results-column" ref={resultRef}>
    <Card className={data ? 'results-card has-results' : 'results-card'} title={ranked ? 'Ranked opportunities' : 'Analysis results'} subtitle={data ? data.name + (data.resumeId ? ' · Resume #' + data.resumeId : '') : 'Compare a resume against job requirements'} icon={ranked ? 'compare' : 'target'}>
      {busy ? <div className="result-loading" role="status"><span className="spinner"/><h3>Analyzing your resume</h3><p>Comparing recognized skills with job requirements…</p><Skeleton rows={3}/></div> : !data ? <Empty icon="scan" title="Ready when you are">Select a resume and {ranked ? 'compare it with all saved jobs' : 'choose a job description'} to discover your match score and skill gaps.</Empty> : <><div className="results-meta"><span>{data.matches.length} {data.matches.length === 1 ? 'opportunity' : 'opportunities'}</span><span className="completed"><Icon name="check" size={14}/> Analysis complete</span></div>
      {data.matches.map((match,index) => <article className={'match-card ' + (index === 0 && scoreValue(match) !== null && data.matches.length > 1 ? 'top-match' : '')} key={match.jobId}><div className="match-title"><div className="match-company-icon"><Icon name="briefcase" size={21}/></div><div><h3>{match.title}</h3><p>{match.company}</p>{index === 0 && scoreValue(match) !== null && data.matches.length > 1 && <span className="best-label"><Icon name="spark" size={12}/> TOP MATCH</span>}</div><ScoreBadge value={scoreValue(match)} exact/></div>
      {ranked || data.matches.length > 1 ? <><div className="ranked-progress"><Progress value={scoreValue(match)}/><div><span>{match.matched.length} matched</span><span>{match.missing.length} to review</span></div></div><button type="button" className="expand-detail" aria-expanded={expanded === match.jobId} onClick={()=>setExpanded(expanded === match.jobId ? null : match.jobId)}>{expanded === match.jobId ? 'Hide details' : 'View analysis details'}<Icon name={expanded === match.jobId ? 'down' : 'chevron'} size={16}/></button>{expanded === match.jobId && <MatchDetails match={match} request={request} resumeId={data.resumeId}/>}</> : <MatchDetails match={match} request={request} resumeId={data.resumeId} full/>}</article>)}<div className="detected"><h4>Skills detected in resume</h4><Skills items={data.skills}/></div></>}
    </Card>
  </div>;
}
function Analysis({ request, workspace, selected, setSelected, forceSave, setForceSave, refresh, refreshHistory, ranked, data, setData, notify, initialJob }) {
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
  const resultRef = useRef(null);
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
      const result = await request('/match',form);
      setData({...result, previewText: result.previewText}); setNotice({message: result.matches.length + (result.matches.length===1?' match':' matches') + ' added to history.'}); notify({message:'Analysis completed successfully.'});
      if (form.get('save') && !form.get('saved')) {
        setSave(false);
        try { await refresh(); setSelected(String(result.resumeId)); }
        catch { setNotice({error:true,message:'Analysis and resume saved. Refresh to update the saved resume list.'}); }
      }
      void refreshHistory();
      if (window.matchMedia('(max-width: 1000px)').matches) resultRef.current?.scrollIntoView({block:'start'});
    } catch(e) {setNotice({error:true,message:e.message});}
    finally {setBusy(false);}
  }
  return <><PageHeading eyebrow={ranked ? 'OPPORTUNITY INTELLIGENCE' : 'CAREER INTELLIGENCE'} title={ranked ? 'Job comparison' : 'Resume analysis'} action={<LinkButton page="jobs" icon="plus">Add job description</LinkButton>}>{ranked ? 'Compare selected saved opportunities and identify your strongest qualification alignment.' : 'Understand how your skills align with a role and identify the gaps that matter.'}</PageHeading>
    <div className={'analysis-layout ' + (data ? 'with-results' : '')}><div className="setup-column"><Card title={ranked ? 'Comparison setup' : 'Analysis setup'} subtitle="Choose the resume and requirements to compare" icon="document">
      <form className="form-stack" onSubmit={submit}>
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
        {ranked ? <><input type="hidden" name="job" value=""/><label>Choose up to 10 opportunities (none selected = all)</label><div className="compare-options">{workspace?.jobs.map(j=><label key={j.id} className="checkbox-row"><input type="checkbox" checked={compareIds.includes(j.id)} disabled={busy||(!compareIds.includes(j.id)&&compareIds.length>=10)} onChange={e=>setCompareIds(ids=>e.target.checked?[...ids,j.id]:ids.filter(id=>id!==j.id))}/><span>{j.title} · {j.company}</span></label>)}</div></> : <><label htmlFor={prefix + "job-select"}>Job description</label><select id={prefix + "job-select"} name="job" value={job} onChange={e=>setJob(e.target.value)} disabled={busy}><option value="">Rank all saved jobs</option>{workspace?.jobs.map(j=><option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}</select></>}
        {workspace?.jobs.length === 0 && <div className="inline-hint"><Icon name="alert" size={17}/> <span><a href="#jobs">Add a job description</a> to start your first analysis.</span></div>}
        <p className="method-note">Analysis sends the selected resume and job text to your configured AI provider. Compatibility is not an ATS or hiring prediction.</p><Button type="submit" className="wide-btn" icon={ranked?'compare':'scan'} disabled={!workspace||busy||uploading||text.length>100000&&!selected} formNoValidate={workspace?.jobs.length===0}>{busy ? 'Analyzing…' : ranked ? 'Compare all jobs' : 'Analyze resume'}</Button><Notice notice={notice}/>
      </form></Card>{data?.previewText && <Card className="preview-card" title="Analyzed resume" subtitle="Extracted text from the submitted document"><DocumentPreview text={data.previewText} label="Submitted resume text"/></Card>}</div><Results data={data} request={request} ranked={ranked} resultRef={resultRef} busy={busy}/></div></>;
}

function Search({ value, setValue, placeholder }) {
  return <div className="search-field"><Icon name="search" size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>setValue(e.target.value)}/>{value && <button type="button" className="icon-btn" aria-label="Clear search" onClick={()=>setValue('')}><Icon name="close" size={15}/></button>}</div>;
}
function SavedResumes({ workspace, onReuse, onNew, onAts, request }) {
  const [preview,setPreview]=useState(null),[previewError,setPreviewError]=useState(null),[previewBusy,setPreviewBusy]=useState(false),[versions,setVersions]=useState([]);
  useEffect(()=>{request('/career?versions').then(d=>setVersions(d.versions)).catch(e=>setPreviewError(e.message));},[request]);
  async function view(id){setPreviewBusy(true);setPreviewError(null);try{setPreview(await request('/resume-preview',new URLSearchParams({saved:String(id)})));}catch(e){setPreviewError(e.message);}finally{setPreviewBusy(false);}}
  const [query,setQuery] = useState('');
  const all = workspace?.resumes ?? [];
  const rows = all.filter(item => (item.name + ' ' + item.id).toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="YOUR DOCUMENT LIBRARY" title="Saved resumes" action={<Button icon="plus" onClick={onNew}>Add a resume</Button>}>Manage your saved resume references and reuse them for future analyses.</PageHeading>
    <Card title="Resume library" icon="document" subtitle={all.length + ' saved ' + (all.length === 1 ? 'resume' : 'resumes')} action={<Search value={query} setValue={setQuery} placeholder="Search resumes…"/>}>
      {!workspace ? <Skeleton/> : rows.length ? <div className="resume-grid">{rows.map(resume=><article className="resume-card" key={resume.id}><span className="file-icon"><Icon name="document" size={26}/></span><div className="resume-card-copy"><h3>{resume.name}</h3><p>Resume #{resume.id}</p></div><span className="pill success"><Icon name="check" size={13}/> Saved</span><div className="resume-actions"><Button variant="secondary" icon="scan" onClick={()=>onReuse(resume.id)}>Match resume</Button><Button variant="secondary" disabled={previewBusy} onClick={()=>view(resume.id)}>Preview</Button><Button variant="secondary" icon="shield" onClick={()=>onAts(resume.id)}>ATS check</Button></div></article>)}</div> : <Empty icon="document" title={all.length ? 'No matching resumes' : 'No saved resumes yet'} action={all.length ? <Button variant="secondary" onClick={()=>setQuery('')}>Clear search</Button> : <Button icon="plus" onClick={onNew}>Add a resume</Button>}>{all.length ? 'Try a different candidate name or resume number.' : 'Analyze a resume with the save option selected to build your library.'}</Empty>}
    </Card><Notice notice={previewError?{error:true,message:previewError}:null}/>{previewBusy&&<Skeleton/>}{preview&&<Card title={preview.name} subtitle="Saved document text"><DocumentPreview text={preview.text}/><Button variant="secondary" onClick={()=>setPreview(null)}>Close preview</Button></Card>}{versions.length>0&&<Card title="Version history" subtitle="Tailored versions saved from original resumes">{versions.map(({data:v,id})=><div key={id} className="career-list-row"><div><h3>{v.name}</h3><small>Version #{v.id} · Original #{v.originalId}</small></div><Button variant="secondary" onClick={()=>view(v.id)}>Preview version</Button></div>)}</Card>}</>;
}
function Jobs({ workspace, request, refresh, notify, onMatch }) {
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
    <Card title="Add a job description" subtitle="Enter role details or import a document" icon="plus"><form className="form-stack" onSubmit={submit}><label htmlFor="job-url">Original listing URL</label><div className="import-row"><input id="job-url" name="url" type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://jobs.lever.co/..." maxLength={2000}/><Button type="button" variant="secondary" disabled={!url||importBusy||saving} onClick={importUrl}>{importBusy?'Importing…':'Import'}</Button></div><p className="method-note">Direct import: public Greenhouse and Lever postings. For LinkedIn, Indeed, Naukri and other sites, paste or upload the description and keep its original link.</p><label htmlFor="job-location">Location (optional)</label><input id="job-location" name="location" value={location} onChange={e=>setLocation(e.target.value)} maxLength={200}/><label htmlFor="job-type">Employment type (optional)</label><input id="job-type" name="employmentType" value={employmentType} onChange={e=>setEmploymentType(e.target.value)} maxLength={100}/><label htmlFor="job-title">Job title</label><input id="job-title" name="title" maxLength={120} value={jobEdits.title ?? jobDetails.title ?? ''} onChange={e=>setJobEdits(prev=>({...prev,title:e.target.value}))} placeholder="e.g. Frontend Developer" required/><label htmlFor="company">Company</label><input id="company" name="company" maxLength={120} value={jobEdits.company ?? jobDetails.company ?? ''} onChange={e=>setJobEdits(prev=>({...prev,company:e.target.value}))} placeholder="Company name" required/><Upload key={revision} id="job-upload" request={request} disabled={saving} busy={uploading} setBusy={setUploading} onText={imported}/><label htmlFor="description">Job description or required skills <small>{description.length.toLocaleString()} / 20,000</small></label><textarea id="description" name="description" rows={7} maxLength={20000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Paste the job description or list the required skills." readOnly={saving||uploading} required/>{description.length>20000&&<Notice notice={{error:true,message:'Shorten the description to 20,000 characters.'}}/>}<Button icon="plus" type="submit" disabled={importBusy||saving||uploading||description.length>20000} className="wide-btn">{saving?'Saving…':'Save job description'}</Button><Notice notice={notice}/></form></Card>
    <Card title="Job library" icon="briefcase" subtitle={all.length+' saved job descriptions'} action={<Search value={query} setValue={setQuery} placeholder="Search saved jobs"/>}><div className="job-filter-row"><label><span>Location</span><select aria-label="Filter by location" value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value="">All locations</option>{locations.map(value=><option key={value}>{value}</option>)}</select></label><label><span>Employment type</span><select aria-label="Filter by employment type" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="">All types</option>{types.map(value=><option key={value}>{value}</option>)}</select></label></div>{!workspace?<Skeleton/>:jobs.length?<div className="job-list">{jobs.map(job=><article key={job.id} className="job-row"><span className="file-icon"><Icon name="briefcase"/></span><div><h3>{job.title}</h3><p>{job.company} · Job #{job.id}</p><div className="job-row-actions"><Button variant="secondary" icon="scan" onClick={()=>onMatch(job.id)}>Match resume</Button></div></div><div className="job-meta">{job.location&&<small>{job.location}</small>}{job.employmentType&&<small>{job.employmentType}</small>}{job.url&&<a href={job.url} target="_blank" rel="noreferrer">Original posting ↗</a>}</div></article>)}</div>:<Empty icon="briefcase" title={all.length?'No matching jobs':'No job descriptions yet'}>{all.length?'Try a different role or company.':'Add your first job description to start comparing resumes.'}</Empty>}</Card></div></>;
}
function History({ history, notice, retry }) {
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('all');
  const rows = (history??[]).map(parseHistory).filter(r=>(r.candidate+' '+r.title+' '+r.company).toLowerCase().includes(query.toLowerCase()) && (filter==='all'||scoreTone(r.score)===filter));
  return <><PageHeading eyebrow="YOUR CAREER JOURNEY" title="Analysis history" action={<LinkButton page="analysis" icon="scan" variant="primary">New analysis</LinkButton>}>Review your completed comparisons, match scores and skill insights.</PageHeading><Card title="All analyses" icon="history" subtitle={(history?.length??0)+' recorded comparisons'}><div className="table-controls"><Search value={query} setValue={setQuery} placeholder="Search candidate, job or company…"/><select aria-label="Filter by match score" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All match scores</option><option value="success">80–100%</option><option value="warning">50–79%</option><option value="danger">Below 50%</option><option value="neutral">N/A</option></select><Button variant="secondary" icon="history" onClick={retry}>Refresh</Button></div><Notice notice={notice}/>{!history&&!notice?.error?<Skeleton/>:rows.length?<HistoryTable rows={rows}/>:<Empty icon="history" title={history?.length?'No matching analyses':'No analyses yet'}>{history?.length?'Adjust your search or score filter.':'Run a resume analysis to start recording your results.'}</Empty>}</Card></>;
}

function Workspace({ username, request, onLogout, signingOut, notify, theme, onToggleTheme, onUsernameChange }) {
  const [page,setPage]=useState(activePage);
  const [workspace,setWorkspace]=useState(null);
  const [history,setHistory]=useState(null);
  const [notice,setNotice]=useState(null);
  const [historyNotice,setHistoryNotice]=useState(null);
  const [selected,setSelected]=useState(''); const [atsSelection,setAtsSelection]=useState('');
  const [forceSave,setForceSave]=useState(false);
  const [initialJob,setInitialJob]=useState(null);
  const [analysis,setAnalysis]=useState(null);
  const [ranking,setRanking]=useState(null);
  async function refresh() {
    const result=await request('/workspace');setWorkspace(result);return result;
  }
  async function refreshHistory() {
    try {const result=await request('/history');setHistory(result);setHistoryNotice(null);}
    catch(e){setHistoryNotice({error:true,message:e.message});}
  }
  async function refreshAll() {
    setNotice(null);
    try {await refresh();}catch(e){setNotice({error:true,message:e.message});}
    await refreshHistory();
  }
  useEffect(()=>{void refreshAll();},[]);
  useEffect(()=>{const change=()=>{setPage(activePage());window.scrollTo(0,0);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  function newResume(){setSelected('');setInitialJob({id:''});setForceSave(true);go('analysis');}
  function matchJob(id){setInitialJob({id});setForceSave(false);go('analysis');}
  function reuse(id){setSelected(String(id));setForceSave(false);go('analysis');} function checkAts(id){setAtsSelection(String(id||''));go('ats');}
  return <Shell username={username} page={page} onLogout={onLogout} signingOut={signingOut} theme={theme} onToggleTheme={onToggleTheme}>
    {page==='overview'&&<Overview request={request} username={username} workspace={workspace} history={history} notice={notice||historyNotice} retry={refreshAll} newResume={newResume}/>}
    {page!=='overview'&&notice?.error&&<div className="global-error"><Notice notice={notice}/><Button variant="secondary" onClick={refreshAll}>Retry</Button></div>}
    <div hidden={page!=='analysis'}><div className="ats-crosslink"><Icon name="shield" size={18}/><span>Check document formatting separately from job compatibility.</span><LinkButton page="ats">ATS readiness</LinkButton></div><Analysis request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={forceSave} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} data={analysis} setData={setAnalysis} notify={notify} initialJob={initialJob}/></div>
    {page==='resumes'&&<SavedResumes request={request} workspace={workspace} onReuse={reuse} onNew={newResume} onAts={checkAts}/>}
    {page==='ats'&&<AtsPage request={request} workspace={workspace} initialSaved={atsSelection}/>}
    {page==='jobs'&&<Jobs request={request} workspace={workspace} refresh={refresh} notify={notify} onMatch={matchJob}/>}
    <div hidden={page!=='comparison'}><Analysis key="ranking" request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={false} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} ranked data={ranking} setData={setRanking} notify={notify}/></div>
    {page==='history'&&<><History history={history} notice={historyNotice} retry={refreshHistory}/><EvidenceHistory request={request}/><div className="ats-crosslink"><Icon name="shield" size={18}/><span>Formatting diagnostics are stored separately from qualification matches.</span><LinkButton page="ats">ATS check history</LinkButton></div></>}
    {['profile','tracker','gap','roadmap','interview','copilot','tailor','settings'].includes(page)&&<CareerTools key={page} page={page} workspace={workspace} request={request} refresh={refresh} onLogout={onLogout} username={username} onUsernameChange={onUsernameChange}/>}
  </Shell>;
}

export default function CareerApp({ request = apiRequest }) {
  const [username,setUsername]=useState(null);
  const [theme, onToggleTheme] = useTheme();

  const [notice,setNotice]=useState(null);
  const [signingOut,setSigningOut]=useState(false);

  useEffect(()=>{const ended=()=>{setUsername('');setNotice({message:'Your session ended. Sign in to continue.'});};window.addEventListener('session-ended',ended);request('/session').then(s=>setUsername(s.username)).catch(e=>{setNotice({error:true,message:e.message});setUsername('');});return()=>window.removeEventListener('session-ended',ended);},[request]);
  useEffect(()=>{if(!notice || notice.error || !username)return;const timer=setTimeout(()=>setNotice(null),4500);return()=>clearTimeout(timer);},[notice,username]);
  async function logout(){setSigningOut(true);try{await request('/logout',new URLSearchParams());setUsername('');setNotice(null);}catch(e){setNotice({error:true,message:e.message});}finally{setSigningOut(false);}}
  function signedIn(name){setNotice(null);setUsername(name);go('overview');}
  return <div className="app">
    {username===null?<div className="checking-session"><Brand/><span className="spinner"/><p>Preparing your workspace…</p></div>:username?<><Workspace username={username} request={request} onLogout={logout} signingOut={signingOut} notify={setNotice} theme={theme} onToggleTheme={onToggleTheme} onUsernameChange={setUsername}/>{notice&&<div className="toast"><Notice notice={notice}/><button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setNotice(null)}><Icon name="close"/></button></div>}</>:<Auth request={request} onSuccess={signedIn} notice={notice} onNotice={setNotice} theme={theme} onToggleTheme={onToggleTheme}/>}
  </div>;
}

function EvidenceMatch({match,score,resumeId,request,full}){
 const data=match.intelligence, labels={exact:'Demonstrated',transferable:'Transferable',unverified:'Not evidenced',contradicted:'Unmet'};
 const sorted=[...data.requirements].sort((a,b)=>Number(b.priority==='required')-Number(a.priority==='required')||Number(a.status==='exact')-Number(b.status==='exact'));
 return <div className="match-details"><div className="score-summary"><div className="score-summary-main"><span className="eyebrow">Qualification alignment</span><Score value={score} large={full}/></div><div className="coverage-stats"><div><span>Mandatory demonstrated</span><strong>{data.mandatoryConfirmed}<small> / {data.mandatoryTotal}</small></strong></div><div><span>To verify or improve</span><strong>{match.missing.length}</strong></div></div><p>Evidence-based compatibility. Not an ATS result or a hiring probability.</p></div>
 <div className="intelligence-components">{Object.entries(data.components).map(([name,value])=><div key={name}><span>{name}</span><Progress value={value} label={name}/><strong>{value}%</strong></div>)}</div>
 {match.location&&<p>{match.location} · {match.employmentType||'Employment type not listed'}</p>}{match.url&&<a href={match.url} target="_blank" rel="noreferrer">View original listing ↗</a>}
 <div className="listing-details">{data.details?.map(d=><div key={d.field}><small>{d.field}</small><strong>{d.value}</strong></div>)}</div><h4 className="evidence-heading">Requirement-by-requirement evidence</h4>{sorted.length?sorted.map((item,i)=><article className="evidence-row" key={i}><div className="evidence-top"><div><small>{item.priority} · {item.category}</small><h4>{item.label}</h4></div><span className={'evidence-status '+item.status}>{labels[item.status]}</span></div><p>{item.reason}</p><div className="evidence-quotes"><div><small>Job requirement</small><blockquote>{item.requirementEvidence}</blockquote></div><div><small>Resume evidence</small><blockquote>{item.evidence||'Not stated in this resume.'}</blockquote></div></div>{item.status!=='exact'&&<p className="evidence-next"><strong>Next step:</strong> {item.nextStep}</p>}</article>):<Empty title="No explicit qualifications extracted">Check the job listing and add its requirements.</Empty>}
 <p className="method-note">Required qualifications have weight 3; preferred and unspecified have weight 1. Demonstrated = full credit, transferable = 35%, not evidenced or unmet = 0. Related experience is not proof of proficiency. Verify model interpretations manually.</p><ReportActions request={request} match={match} resumeId={resumeId}/></div>;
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
  if (!categories.size) return null;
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
  return <Card title="Account username" icon="document" subtitle="Choose the name displayed throughout Qualivern and used to sign in."><form className="form-stack" onSubmit={save}><label htmlFor="account-username">Username</label><input id="account-username" value={value} onChange={e=>setValue(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32} required/><small className="field-hint">3–32 letters, numbers, dots, underscores or hyphens. Your email and career data will stay unchanged.</small><Button type="submit" disabled={busy||!valid||value.trim().toLowerCase()===username}>{busy?'Saving…':'Save username'}</Button><Notice notice={notice}/></form></Card>;
}

function CareerTools({page,workspace,request,refresh,onLogout,username,onUsernameChange}){
 const [records,setRecords]=useState(null),[notice,setNotice]=useState(null),[busy,setBusy]=useState(false),[resumeId,setResumeId]=useState(''),[jobId,setJobId]=useState(''),[question,setQuestion]=useState(''),[profile,setProfile]=useState(''),[result,setResult]=useState(null),[draft,setDraft]=useState(''),[version,setVersion]=useState(''),[accepted,setAccepted]=useState([]),[confirm,setConfirm]=useState('');
 const [application,setApplication]=useState({stage:'Saved',notes:'',deadline:'',followup:'',resumeId:''});
 const stages=['Saved','Preparing','Applied','Interview Scheduled','Offer Received','Rejected','Withdrawn'];
 async function reload(){const kind=page==='profile'?'profile':page==='tracker'?'applications':page==='settings'?'profile':page==='tailor'?'advice,versions':'advice';const data=await request('/career?'+kind);setRecords(data);return data;}
 useEffect(()=>{reload().then(data=>setProfile(data.profile?.[0]?.data?.text||'')).catch(e=>setNotice({error:true,message:e.message}));},[]);
 useEffect(()=>{if(page==='tracker'){const found=records?.applications?.find(a=>String(a.data.jobId)===jobId);setApplication(found?{stage:found.data.stage,notes:found.data.notes,deadline:found.data.deadline,followup:found.data.followup,resumeId:found.data.resumeId}:{stage:'Saved',notes:'',deadline:'',followup:'',resumeId:''});}},[jobId,records]);
 const resumeSelect=<><label htmlFor="career-resume">Saved resume</label><select id="career-resume" value={resumeId} onChange={e=>setResumeId(e.target.value)}><option value="">Select a resume</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select></>;
 const jobSelect=<><label htmlFor="career-job">Saved job</label><select id="career-job" value={jobId} onChange={e=>setJobId(e.target.value)}><option value="">Select an opportunity</option>{workspace?.jobs.map(j=><option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}</select></>;
 async function work(fn){setBusy(true);setNotice(null);try{await fn();}catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}}
 async function generate(){await work(async()=>{setResult(null);setAccepted([]);const data=await request('/career-advice',new URLSearchParams({mode:page,resumeId,jobId,question}));setResult(data.result);setDraft(data.original||'');await reload();setNotice({message:'Analysis saved to your workspace.'});});}
 function download(){const url=URL.createObjectURL(new Blob([draft],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(version.trim()||'tailored-resume')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <><PageHeading title={careerTitles[page]}>{careerDescriptions[page]}</PageHeading><Notice notice={notice}/>{!records&&!notice?.error&&<Skeleton/>}
 {page==='profile'&&<div className="career-columns"><Card title="Profile extraction" subtitle="Review the extracted facts before saving." icon="document"><div className="form-stack">{resumeSelect}<Button disabled={!resumeId||busy} onClick={()=>work(async()=>{const data=await request('/career-profile',new URLSearchParams({saved:resumeId}));setProfile(data.entries.map(e=>e.category.toUpperCase()+': '+e.label+'\nEvidence: '+e.evidence).join('\n\n'));setNotice({message:'Extracted draft. Review and add your preferences before saving.'});})}>{busy?'Working…':'Extract profile'}</Button><LinkButton page="analysis">Add a resume</LinkButton><p className="method-note">Resume content is sent to your configured AI provider when you request extraction or analysis.</p></div></Card><Card title="Verified profile" subtitle="Edit skills, experience, education, career interests, preferred locations and target roles."><div className="form-stack"><label htmlFor="profile-content">Your professional information</label><textarea id="profile-content" rows={18} value={profile} onChange={e=>setProfile(e.target.value)} maxLength={50000} placeholder="Your skills, projects, achievements, target roles and preferences…"/><Button disabled={busy||!profile.trim()} onClick={()=>work(async()=>{await request('/career-profile',new URLSearchParams({profile}));await reload();setNotice({message:'Profile saved.'});})}>Save verified profile</Button></div><ProfileSummary profile={profile}/></Card></div>}
 {page==='tracker'&&<div className="career-columns"><Card title="Update application" icon="briefcase"><div className="form-stack">{jobSelect}<label htmlFor="stage">Stage</label><select id="stage" value={application.stage} onChange={e=>setApplication({...application,stage:e.target.value})}>{stages.map(s=><option key={s}>{s}</option>)}</select><label htmlFor="app-resume">Associated resume</label><select id="app-resume" value={application.resumeId} onChange={e=>setApplication({...application,resumeId:e.target.value})}><option value="">No resume selected</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select><label htmlFor="deadline">Application deadline</label><input id="deadline" type="date" value={application.deadline} onChange={e=>setApplication({...application,deadline:e.target.value})}/><label htmlFor="followup">Follow-up date</label><input id="followup" type="date" value={application.followup} onChange={e=>setApplication({...application,followup:e.target.value})}/><label htmlFor="app-notes">Notes</label><textarea id="app-notes" rows={5} value={application.notes} maxLength={10000} onChange={e=>setApplication({...application,notes:e.target.value})}/><Button disabled={!jobId||busy} onClick={()=>work(async()=>{await request('/career-application',new URLSearchParams({job:jobId,...application}));await reload();setNotice({message:'Application updated.'});})}>Save application</Button></div></Card><Card title="Pipeline" subtitle="Your tracked opportunities"><div className="pipeline-summary">{stages.map(stage=><div key={stage}><small>{stage}</small><strong>{records?.applications?.filter(a=>a.data.stage===stage).length||0}</strong></div>)}</div>{records?.applications?.length?records.applications.map(({data:a,id})=><article key={id} className="career-list-row"><div><h3>{a.title}</h3><p>{a.company} · {a.stage}</p>{a.deadline&&<small>Deadline {a.deadline} </small>}{a.followup&&<small>Follow-up {a.followup}</small>}{a.url&&<p><a href={a.url} target="_blank" rel="noreferrer">Original listing ↗</a></p>}</div><Button variant="secondary" onClick={()=>setJobId(String(a.jobId))}>Edit</Button></article>):<Empty title="No tracked applications">Select a saved job to start tracking it.</Empty>}</Card></div>}
 {['gap','roadmap','interview','copilot','tailor'].includes(page)&&<div className="career-columns"><Card title="Context" icon="target" subtitle="Choose the specific resume and real job listing."><div className="form-stack">{resumeSelect}{jobSelect}{['copilot','interview','tailor'].includes(page)&&<><label htmlFor="career-question">{page==='interview'?'Practice answer or request (optional)':page==='copilot'?'Your question':'Focus for tailoring (optional)'}</label><textarea id="career-question" rows={5} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={12000} placeholder={page==='copilot'?'What qualifications am I missing?':'Enter your context…'}/></>}<Button disabled={!resumeId||!jobId||busy||(page==='copilot'&&!question.trim())} onClick={generate}>{busy?'Analyzing…':page==='copilot'?'Ask copilot':page==='interview'?'Generate practice & feedback':'Generate '+careerTitles[page].toLowerCase()}</Button><p className="method-note">AI uses the selected documents and saved profile. Check all recommendations against the original facts.</p></div></Card><Card title={page==='tailor'?'Review individual edits':'Personalized guidance'} icon="spark" subtitle="Grounded in your chosen documents.">{busy?<div role="status"><Skeleton/><p>Working with your documents…</p></div>:result?(page==='tailor'?<><div className="tailoring-review">{result.edits.map((edit,i)=><article key={i} className="evidence-row"><h4>{edit.reason}</h4><div className="evidence-quotes"><div><small>Before</small><blockquote>{edit.original}</blockquote></div><div><small>Suggested</small><blockquote>{edit.replacement}</blockquote></div></div><Button variant="secondary" disabled={accepted.includes(i)||!draft.includes(edit.original)} onClick={()=>{setDraft(d=>d.replace(edit.original,edit.replacement));setAccepted(a=>[...a,i]);}}>{accepted.includes(i)?'Accepted':'Accept edit'}</Button><Button variant="secondary" disabled={accepted.includes(i)} onClick={()=>setAccepted(a=>[...a,i])}>Reject</Button></article>)}</div><div className="form-stack"><label htmlFor="draft">Review and edit your version</label><textarea rows={14} id="draft" value={draft} onChange={e=>setDraft(e.target.value)}/><label htmlFor="version-name">Version name</label><input id="version-name" value={version} maxLength={120} onChange={e=>setVersion(e.target.value)}/><Button disabled={!draft.trim()||!version.trim()||busy} onClick={()=>work(async()=>{await request('/career-version',new URLSearchParams({resumeId,name:version,text:draft}));await refresh();await reload();setNotice({message:'Resume version saved.'});})}>Save version</Button><Button variant="secondary" disabled={!draft} onClick={download}>Export text</Button></div></>:result.items.map((item,i)=><article className="evidence-row" key={i}><h4>{item.title}</h4><p>{item.detail}</p>{item.evidence&&<blockquote>{item.evidence}</blockquote>}</article>)):<Empty title="Ready for your context">Select a resume and job to get started.</Empty>}
 {page!=='tailor'&&records?.advice?.filter(a=>a.data.mode===page).length>0&&<details className="saved-guidance"><summary>Previous sessions</summary>{records.advice.filter(a=>a.data.mode===page).map(a=><button key={a.id} className="history-guidance" onClick={()=>{setResult(a.data.result);setResumeId(String(a.data.resumeId));setJobId(String(a.data.jobId));setQuestion(a.data.question||'');}}>{new Date(a.updatedAt).toLocaleString()} · {a.data.question||careerTitles[page]}</button>)}</details>}</Card></div>}
 {page==='settings'&&<AccountUsername username={username} request={request} onChange={onUsernameChange}/>}
 {page==='settings'&&<Card title="Delete career data" subtitle="This removes saved documents, reports, applications, profile, analyses and AI cache from your account." icon="shield"><div className="form-stack"><p>This action is permanent. Choose career data only or delete your sign-in account as well.</p><label htmlFor="delete-confirm">Type DELETE to confirm</label><input id="delete-confirm" value={confirm} onChange={e=>setConfirm(e.target.value)}/><Button variant="secondary" disabled={confirm!=='DELETE'||busy} onClick={()=>work(async()=>{await request('/career-delete',new URLSearchParams({confirmation:confirm}));window.dispatchEvent(new Event('session-ended'));})}>Delete all career data</Button><Button variant="secondary" disabled={confirm!=='DELETE'||busy} onClick={()=>work(async()=>{await request('/career-account-delete',new URLSearchParams({confirmation:confirm}));window.dispatchEvent(new Event('session-ended'));})}>Delete account and data</Button></div></Card>}
 </>;
}


function CareerOverview({records,error}){
 const applications=records?.applications||[], recent=records?.matches?.[0]?.data?.matches||[], priorities=recent.flatMap(m=>m.intelligence?.requirements?.filter(r=>r.priority==='required'&&r.status!=='exact').map(r=>({...r,job:m.title}))||[]).slice(0,5);
 const stages=['Saved','Preparing','Applied','Interview Scheduled','Offer Received','Rejected','Withdrawn'];
 return <div className="overview-grid career-overview"><Card title="Priority improvements" subtitle="Mandatory qualifications to review in your latest analysis" icon="target" action={<a className="text-link" href="#gap">Explore gaps <Icon name="arrow" size={15}/></a>}>{error?<Notice notice={{error:true,message:error}}/>:!records?<Skeleton/>:priorities.length?priorities.map((p,i)=><article className="career-list-row" key={i}><span className="priority-icon"><Icon name="alert" size={18}/></span><div><h3>{p.label}</h3><p>{p.job} · {p.status==='unverified'?'Not evidenced':p.status}</p><small>{p.nextStep}</small></div></article>):<Empty title="No current priorities" icon="target">Run a job match to identify requirements to review.</Empty>}</Card><Card title="Application progress" icon="briefcase" action={<a className="text-link" href="#tracker">View tracker <Icon name="arrow" size={15}/></a>}>{error?<Notice notice={{error:true,message:error}}/>:!records?<Skeleton/>:applications.length?<div className="pipeline-bars">{stages.map(stage=>{const count=applications.filter(a=>a.data.stage===stage).length;return <div key={stage}><span>{stage}</span><progress max={applications.length} value={count} aria-label={stage+' applications'}/><strong>{count}</strong></div>;})}</div>:<Empty title="Your pipeline is empty" icon="briefcase">Track a saved job to keep follow-ups organized.</Empty>}</Card></div>;
}

function EvidenceHistory({request}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(null);
 useEffect(()=>{request('/career?matches').then(d=>setRows(d.matches)).catch(e=>setError(e.message));},[request]);
 return <Card title="Detailed analysis archive" subtitle="Revisit the original requirement evidence and recommendations">{error?<Notice notice={{error:true,message:error}}/>:!rows?<Skeleton/>:!rows.length?<Empty title="No evidence reports yet">New job matches will appear here.</Empty>:rows.map(({id,data,updatedAt})=><article key={id} className="career-list-row"><div><h3>{data.name}</h3><p>{data.matches.length} {data.matches.length===1?'job':'jobs'} · {new Date(updatedAt).toLocaleString()}</p></div><Button variant="secondary" onClick={()=>setSelected(selected?.id===id?null:{id,data})}>{selected?.id===id?'Close report':'Open report'}</Button></article>)}{selected&&<div>{selected.data.matches.map(match=><Card key={match.jobId} title={match.title} subtitle={match.company}><EvidenceMatch match={match} score={scoreValue(match)} resumeId={selected.data.resumeId} request={request} full/></Card>)}</div>}</Card>;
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
function AtsPage({request,workspace,initialSaved}){
 const [mode,setMode]=useState(initialSaved?'saved':'file'),[saved,setSaved]=useState(initialSaved||''),[file,setFile]=useState(null),[text,setText]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null),[report,setReport]=useState(null),[archive,setArchive]=useState(null),[archiveError,setArchiveError]=useState(''),[filter,setFilter]=useState('all'),[drag,setDrag]=useState(false);
 const input=useRef(null),reportRef=useRef(null);
 async function loadArchive(){try{const data=await request('/career?ats');setArchive(data.ats||[]);setArchiveError('');}catch(e){setArchiveError(e.message);}}
 useEffect(()=>{void loadArchive();},[request]);
 function choose(f){
   if(!f)return;
   if(!/\.(pdf|docx)$/i.test(f.name)||f.size===0||f.size>5*1024*1024){setFile(null);setNotice({error:true,message:'Choose a non-empty PDF or DOCX file up to 5 MB.'});if(input.current)input.current.value='';return;}
   setFile(f);setNotice(null);setReport(null);
 }
 function changeMode(value){setMode(value);setNotice(null);setReport(null);}
 async function submit(e){
   e.preventDefault();if(busy)return;
   setBusy(true);setReport(null);setNotice(null);setFilter('all');
   try{
     const result=mode==='file'?await request('/ats-file?'+file.name.split('.').pop().toLowerCase(),file):await request('/ats-text',new URLSearchParams(mode==='saved'?{saved}:{text}));
     setReport(result);void loadArchive();
     if(window.innerWidth<950)requestAnimationFrame(()=>reportRef.current?.scrollIntoView({block:'start',behavior:'instant'}));
   }catch(error){setNotice({error:true,message:error.message});}finally{setBusy(false);}
 }
 function exportReport(){
   if(!report)return;
   const body=atsReportText(report);
   const url=URL.createObjectURL(new Blob([body],{type:'text/plain'}));const link=document.createElement('a');link.href=url;link.download='ats-readiness-report.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
 }
 const checks=report?.checks||[],groups=atsCategories(checks),visible=filterAtsChecks(checks,filter);
 const counts=Object.fromEntries(Object.keys(atsStatus).map(s=>[s,checks.filter(c=>c.status===s).length]));
 const canRun=mode==='file'?Boolean(file):mode==='saved'?Boolean(saved):Boolean(text.trim());
 return <><PageHeading title="ATS readiness" action={<LinkButton page="analysis" icon="target">Job compatibility</LinkButton>}>Inspect how readable your resume is to automated parsers, before you apply. Separate from job-specific matching.</PageHeading>
  <div className="ats-layout"><div className="ats-input-column">
   <Card title="Check a resume" subtitle="Upload the original file for the most complete assessment." icon="document">
    <form className="form-stack" onSubmit={submit}>
     <div className="ats-tabs" role="group" aria-label="Resume source">{[['file','Upload'],['saved','Saved text'],['text','Paste text']].map(([value,label])=><button type="button" className={mode===value?'active':''} aria-pressed={mode===value} disabled={busy} onClick={()=>changeMode(value)} key={value}>{label}</button>)}</div>
     {mode==='file'?<div className={'ats-dropzone '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(!busy)choose(e.dataTransfer.files[0]);}}>
      <Icon name="upload" size={27}/><strong>{file?file.name:'Drop your resume here'}</strong><small>{file?Math.max(1,Math.round(file.size/1024))+' KB · ready to inspect':'PDF or DOCX · up to 5 MB'}</small><label htmlFor="ats-file" className="btn secondary">{file?'Change document':'Choose document'}</label><input className="sr-only" ref={input} id="ats-file" type="file" accept=".pdf,.docx" disabled={busy} onChange={e=>choose(e.target.files[0])}/>
     </div>:mode==='saved'?<><label htmlFor="ats-saved">Saved resume</label><select id="ats-saved" value={saved} disabled={busy} onChange={e=>{setSaved(e.target.value);setReport(null);}}><option value="">Choose a saved resume</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select><p className="method-note">Saved resumes contain extracted text, not original formatting. Only text checks are available.</p></>:<><label htmlFor="ats-paste">Resume text</label><textarea id="ats-paste" rows={10} maxLength={100000} value={text} disabled={busy} onChange={e=>{setText(e.target.value);setReport(null);}} placeholder="Paste the text of your resume."/><p className="method-note">Layout, font and file readability cannot be assessed from pasted text.</p></>}
     <Button type="submit" className="wide-btn" icon="shield" disabled={!canRun||busy}>{busy?'Inspecting document…':'Run readiness check'}</Button>
    </form><Notice notice={notice}/>
    <p className="ats-privacy"><Icon name="shield" size={15}/> No AI provider is used. Diagnostic results are saved privately; new uploads and pasted text are not retained in the report archive.</p>
   </Card>
   <Card title="Recent checks" subtitle="Your private diagnostic history." icon="history" action={<Button variant="secondary" onClick={loadArchive}>Refresh</Button>}>
    {archiveError?<Notice notice={{error:true,message:archiveError}}/>:archive===null?<Skeleton/>:archive.length===0?<Empty title="No readiness checks yet" icon="shield">Your results will appear here after a scan.</Empty>:<div className="ats-archive">{archive.slice(0,10).map(row=><button key={row.id} className={'ats-archive-row '+(report?.id===row.id?'selected':'')} aria-pressed={report?.id===row.id} onClick={()=>{setReport({...row.data,id:row.id});setFilter('all');setNotice(null);}} disabled={busy}><div><strong>{row.data.label}</strong><small>{row.data.source.toUpperCase()} · {row.data.assessed}% coverage · {new Date(row.updatedAt).toLocaleDateString()}</small></div><b>{row.data.score??'—'}</b><Icon name="chevron" size={16}/></button>)}</div>}
   </Card>
  </div><div className="ats-results" ref={reportRef}>
   {busy?<Card title="Inspecting your resume" icon="scan"><div role="status" className="ats-loading"><span className="spinner"/> Reading document structure and text…</div><Skeleton rows={5}/></Card>:!report?<Card title="Document readiness report" icon="shield"><Empty title="See your resume through a parser's eyes" icon="scan">Run a readiness check to see document parsing, contact details, headings, formatting risks and suggested fixes.</Empty><div className="ats-empty-list">{['Selectable text and character integrity','Recognizable headings and contact details','Tables, columns and text boxes','Font sizes and unverified checks'].map(label=><div key={label}><Icon name="check" size={16}/>{label}</div>)}</div></Card>:<>
    <Card title={report.label} subtitle={report.source==='text'?'Text-only assessment':'Original '+report.source.toUpperCase()+' document assessment'} icon="shield" action={<Button variant="secondary" icon="download" onClick={exportReport}>Export</Button>}><AtsScore report={report}/><div className="ats-status-line">{Object.entries(atsStatus).map(([key,label])=><div key={key}><span className={'ats-dot '+key}/><strong>{counts[key]}</strong><small>{label}</small></div>)}</div><p className="method-note">{report.caveat}</p></Card>
    <Card title="Category breakdown" subtitle="Earned points / assessed points; unchecked weight is excluded.">{report.fonts?.length>0&&<p className="method-note">Observed font names: {report.fonts.join(", ")}. Font names alone do not determine ATS compatibility.</p>}{groups.map(({group,total,assessed,earned})=>{return <div className="ats-category" key={group}><div><strong>{group}</strong><small>{assessed===0?'Not checked':earned+' / '+assessed+' pts'} · {assessed}/{total} weight checked</small></div><progress aria-label={group+' earned points out of available weight'} max={total} value={earned}/></div>;})}</Card>
    <Card title="Findings and fixes" subtitle="Issues first, then checks that passed or could not be verified." action={<select aria-label="Filter readiness findings" className="ats-filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All checks</option><option value="attention">Needs attention</option><option value="unknown">Not checked</option></select>}>
      {visible.length===0?<Empty title="No findings in this filter" icon="check">Select another filter to review the other criteria.</Empty>:visible.map(c=><article key={c.id} className="ats-finding"><div className="ats-finding-top"><span className={'ats-finding-icon '+c.status}><Icon name={c.status==='pass'?'check':c.status==='unknown'?'document':'alert'} size={18}/></span><div><h3>{c.title}</h3><small>{c.group} · {c.status==='unknown'?'Excluded from score':c.earned+' / '+c.weight+' points'}</small></div><span className={'ats-status-label '+c.status}>{atsStatus[c.status]}</span></div><p>{c.finding}</p>{c.status!=='pass'&&<div className="ats-fix"><strong>What to do</strong><p>{c.action}</p></div>}</article>)}
    </Card>
    <Card title="Extracted text" subtitle="Review the parse order and check whether essential information is present." icon="document"><p className="method-note">{report.words} extracted words{report.sections.length?' · '+report.sections.join(', '):''}</p>{report.preview!==undefined?(report.preview?<DocumentPreview text={report.preview}/>:<Empty title="No selectable text" icon="alert">Export a text-based version of the document.</Empty>):<Empty title="Text is not retained in scan history" icon="document">Run the check again to inspect the original extracted text.</Empty>}</Card>
   </>}
  </div></div></>;
}
