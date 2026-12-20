import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Landing, NotFound, PublicPage } from './PublicExperience.jsx';
import AccountRecovery from './AccountRecovery.jsx';
import { publicPages } from './public-pages.mjs';
import { Wordmark } from './SiteNavigation.jsx';
import { workspaceTitles as titles } from './navigation.mjs';
import { landingRoutes, authRoutes, readSiteRoute } from './site-routes.mjs';
import { Icon, Button, Notice } from './Controls.jsx';
import { apiRequest } from './api.mjs';
export { apiRequest };

function go(page) { if(location.pathname!=='/')location.assign('/#'+page); else window.location.hash=page; }
function Auth({ request, onSuccess, onNotice, notice, mode }) {
  const register = mode === 'signup';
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
  const switchMode = value => { if(value===register)return; if(value&&loginIdentifier.includes('@'))setEmail(loginIdentifier); if(!value&&username)setLoginIdentifier(username); go(value?'signup':'signin'); setError(null); setVisible(false); setPassword(''); setPasswordTouched(false); setEmailTouched(false); setUsernameTouched(false); onNotice(null); };
  useEffect(()=>{setError(null);setVisible(false);setPassword('');setPasswordTouched(false);setEmailTouched(false);setUsernameTouched(false);},[register]);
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
  return <div className="auth-shell auth-single"><section className="auth-form-side">
    <header className="auth-top"><Wordmark/><a className="auth-home-link" href="#home"><Icon name="arrow" size={17}/> Back to home</a></header>
    <div className="auth-form-wrap"><div className="auth-mode" role="group" aria-label="Authentication"><button type="button" className={!register?'active':''} aria-pressed={!register} disabled={busy} onClick={()=>switchMode(false)}>Sign in</button><button type="button" className={register?'active':''} aria-pressed={register} disabled={busy} onClick={()=>switchMode(true)}>Create account</button></div>
      <div className="auth-form-content" key={register?'register':'login'}><h1>{register ? 'Create your account.' : 'Welcome back.'}</h1><p className="auth-description">{register ? 'Create your Qualivern account to get started.' : 'Sign in to your Qualivern workspace.'}</p><Notice notice={notice}/>
      <form className="form-stack" onSubmit={submit}>
        <div className="auth-field"><label htmlFor="username">{register?'Username':'Username or email'}</label><input id="username" name="username" type="text" placeholder={register?'e.g. alex.morgan':'Your username or email'} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={register?32:254} required value={identifier} onChange={e=>register?setUsername(e.target.value):setLoginIdentifier(e.target.value)} onBlur={()=>setUsernameTouched(true)} onInvalid={()=>setUsernameTouched(true)} aria-invalid={!!usernameError} aria-describedby={usernameError?'username-error':register?'username-hint':undefined}/>{usernameError?<small id="username-error" className="field-error">{usernameError}</small>:register&&<small id="username-hint" className="field-hint">Choose a unique username for your Qualivern account.</small>}</div>
        {register&&<div className="auth-field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)} onBlur={()=>setEmailTouched(true)} onInvalid={()=>setEmailTouched(true)} aria-invalid={!!emailError} aria-describedby={emailError?'email-error':undefined}/>{emailError&&<small id="email-error" className="field-error">{emailError}</small>}</div>}
        <div className="auth-field"><label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" placeholder="Enter your password" type={visible ? 'text' : 'password'} minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} required value={password} onChange={e=>setPassword(e.target.value)} onBlur={()=>setPasswordTouched(true)} onInvalid={()=>setPasswordTouched(true)} aria-invalid={!!passwordError} aria-describedby={register?'password-strength':passwordError?'password-error':undefined}/><button type="button" className="icon-btn" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><Icon name={visible ? 'eyeOff' : 'eye'} size={19}/></button></div>{passwordError&&<small id="password-error" className="field-error">{passwordError}</small>}</div>
        {register && <div id="password-strength" className={'password-strength strength-'+strength}><div className="strength-bars" aria-hidden="true">{[1,2,3,4].map(n=><span className={n<=strength?'filled':''} key={n}/>)}</div><div className="strength-caption"><span>{['Use at least 8 characters','Too short','Fair strength','Good strength','Strong password'][strength]}</span><span>{strength ? strength+'/4' : ''}</span></div><small className="field-hint">Check your email to confirm your account.</small></div>}
        {!register&&<div className="auth-help"><a className="text-link" href="#forgot">Forgot password?</a><a className="text-link" href="#verify">Resend verification</a></div>}<Notice notice={error}/><Button type="submit" disabled={busy} className="wide-btn auth-submit" icon={busy ? undefined : 'arrow'}>{busy ? <><span className="spinner"/> Please wait…</> : register ? 'Create account' : 'Sign in'}</Button>
        {register&&<p className="method-note">Review our <a href="/privacy">privacy information</a> and <a href="/terms">terms</a> before creating an account. <a href="#verify">Resend verification</a></p>}
      </form></div>
    </div><footer className="auth-bottom"><Icon name="shield" size={15}/> Secure sign-in</footer></section></div>;
}

const Workspace=lazy(()=>import('./Workspace.jsx'));
class Recovery extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    return this.state.failed ? <main className="checking-session" role="alert"><Wordmark/><p>This page couldn't load.</p><Button onClick={()=>location.reload()}>Reload page</Button><a href="#home">Back to home</a></main> : this.props.children;
  }
}

export default function CareerApp({ request = apiRequest, initialRoute, initialNotice = null }) {
  const [username,setUsername]=useState(null);
  const [route,setRoute]=useState(()=>initialRoute??readSiteRoute(window.location.pathname,window.location.hash,Object.keys(titles)));
  const [notice,setNotice]=useState(initialNotice);
  const [signingOut,setSigningOut]=useState(false);
  const nextPage=useRef('overview');
  const isLanding=landingRoutes.has(route)||!route;
  const isRecovery=['forgot','reset','verify'].includes(route);

  useEffect(()=>{
    const change=()=>setRoute(readSiteRoute(window.location.pathname,window.location.hash,Object.keys(titles)));
    window.addEventListener('hashchange',change);
    window.addEventListener('popstate',change);
    return()=>{window.removeEventListener('hashchange',change);window.removeEventListener('popstate',change);};
  },[]);
  useEffect(()=>{
    const ended=()=>{setUsername('');setNotice({message:'Your session ended. Sign in to continue.'});};
    window.addEventListener('session-ended',ended);
    if(isLanding||route==='not-found'||isRecovery||username!==null)return()=>window.removeEventListener('session-ended',ended);
    let active=true;
    request('/session').then(s=>{
      if(typeof s?.username!=='string')throw new Error('Unable to confirm your session. Please sign in.');
      if(active)setUsername(s.username);
    }).catch(e=>{if(!active)return;setNotice({error:true,message:e.message});setUsername('');});
    return()=>{active=false;window.removeEventListener('session-ended',ended);};
  },[request,isLanding,isRecovery,route==='not-found',username]);
  useEffect(()=>{if(!notice || notice.error || !username)return;const timer=setTimeout(()=>setNotice(null),4500);return()=>clearTimeout(timer);},[notice,username]);
  useEffect(()=>{
    document.querySelector('meta[name="robots"]')?.setAttribute('content',!route||landingRoutes.has(route)?'index,follow':'noindex,nofollow');
    document.title=publicPages[route]?.title?publicPages[route].title+' | Qualivern':route==='demo'?'Interactive career intelligence demo | Qualivern':route==='not-found'?'Page not found | Qualivern':titles[route]&&username?titles[route]+' | Qualivern':route==='signin'?'Sign in | Qualivern':route==='signup'?'Create account | Qualivern':isRecovery?'Account recovery | Qualivern':'Qualivern - Career intelligence';
    if(username===null)return;
    if(!username && titles[route])nextPage.current=route;
    if(landingRoutes.has(route)||!route)nextPage.current='overview';
    if(username && ['signin','signup'].includes(route) && ['signin','signup'].includes(window.location.hash.slice(1)))go(nextPage.current||'overview');
    if(!landingRoutes.has(route))window.scrollTo(0,0);
  },[route,username]);
  async function logout(){setSigningOut(true);try{await request('/logout',new URLSearchParams());setUsername('');setNotice(null);nextPage.current='overview';go('home');}catch(e){setNotice({error:true,message:e.message});}finally{setSigningOut(false);}}
  function signedIn(name){const target=titles[route]?route:nextPage.current;setNotice(null);setUsername(name);go(target||'overview');}

  let view;
  if(route==='not-found')view=<NotFound signedIn={!!username} Icon={Icon}/>;
  else if(isRecovery)view=<AccountRecovery key={route} request={request} mode={route} initialNotice={notice}/>;
  else if(username===null&&!isLanding)view=<div className="checking-session"><Wordmark/><span className="spinner" role="status" aria-label="Checking session"/></div>;
  else if(isLanding)view=route==='demo'||publicPages[route]?<PublicPage route={route} username={username} Icon={Icon} onLogout={logout} signingOut={signingOut}/>:<Landing username={username} route={route||'home'} Icon={Icon} onLogout={logout} signingOut={signingOut}/>;
  else if(!username)view=<Auth request={request} onSuccess={signedIn} notice={notice} onNotice={setNotice} mode={route==='signup'?'signup':'signin'}/>;
  else view=<><Workspace username={username} request={request} onLogout={logout} signingOut={signingOut} notify={setNotice} onUsernameChange={setUsername}/>{notice&&<div className="toast"><Notice notice={notice}/><button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setNotice(null)}><Icon name="close"/></button></div>}</>;
  return <div className="app"><Recovery key={isLanding?'public':'private'}><Suspense fallback={<div className="checking-session" role="status"><Wordmark/>Loading workspace…</div>}>{view}</Suspense></Recovery></div>;
}
