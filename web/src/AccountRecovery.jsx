import {useState} from 'react';
import {Wordmark} from './SiteNavigation.jsx';
import {Icon,Button,Notice} from './Controls.jsx';

export default function AccountRecovery({mode,request,initialNotice=null}){
 const [email,setEmail]=useState(''),[code,setCode]=useState(''),[password,setPassword]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(initialNotice),[resetSent,setResetSent]=useState(mode==='reset');
 const resend=mode==='verify', reset=mode==='reset'||resetSent;
 async function submit(event){
   event.preventDefault();if(busy)return;
   setBusy(true);setNotice(null);
   try{
     if(resend){await request('/auth-resend',new URLSearchParams({email}));setNotice({message:'If this address has a pending account, a verification email has been requested. Check your inbox and spam folder.'});}
     else if(!reset){await request('/auth-recover',new URLSearchParams({email}));setResetSent(true);setNotice({message:'If an account exists, check your inbox for the recovery code.'});}
     else{await request('/auth-reset',new URLSearchParams({email,code,password}));setCode('');setPassword('');setNotice({message:'Password changed. Sign in with your new password.'});}
   }catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}
 }
 return <div className="auth-shell auth-single"><section className="auth-form-side"><header className="auth-top"><Wordmark href="/"/><a className="auth-home-link" href="/#signin">Back to sign in</a></header><main className="auth-form-wrap"><div className="auth-form-content"><h1>{resend?'Verify your email.':reset?'Reset your password.':'Recover your account.'}</h1><p className="auth-description">{resend?'Request another confirmation email for your account.':reset?'Enter the recovery code from your email and choose a new password.':'Enter the email address associated with your account.'}</p>
 <form className="form-stack" onSubmit={submit}><div className="auth-field"><label htmlFor="recovery-email">Email address</label><input id="recovery-email" type="email" value={email} autoComplete="email" required maxLength={254} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></div>
 {reset&&!resend&&<><div className="auth-field"><label htmlFor="recovery-code">Recovery code</label><input id="recovery-code" value={code} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required/></div><div className="auth-field"><label htmlFor="new-password">New password</label><div className="password-field"><input id="new-password" autoComplete="new-password" type={visible?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required/><button type="button" className="icon-btn" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(v=>!v)}><Icon name={visible?'eyeOff':'eye'} size={19}/></button></div><small className="field-hint">Use a unique password of at least 8 characters.</small></div></>}
 <Notice notice={notice}/><Button type="submit" className="wide-btn" disabled={busy}>{busy?'Please wait.':resend?'Resend verification':reset?'Change password':'Send recovery code'}</Button>{reset&&!resend&&<button className="text-link recovery-resend" type="button" disabled={busy} onClick={async()=>{setBusy(true);try{await request('/auth-recover',new URLSearchParams({email}));setNotice({message:'If an account exists, another code has been requested.'});}catch(e){setNotice({error:true,message:e.message});}finally{setBusy(false);}}}>Request another code</button>}{!resend&&!reset&&<a className="text-link" href="/#verify">Need a new verification email?</a>}<a className="text-link" href="/#signin">Return to sign in</a></form></div></main><footer className="auth-bottom"><Icon name="shield" size={15}/> Account recovery is handled securely by the authentication provider.</footer></section></div>;
}
