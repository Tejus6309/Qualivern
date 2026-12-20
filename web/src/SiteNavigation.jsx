import { useEffect, useRef, useState } from 'react';
import { serviceGroups } from './navigation.mjs';

export function Wordmark({ href = '/#home' }) {
  return <a className="editorial-wordmark" href={href} aria-label={href.endsWith('#overview') ? 'Qualivern overview' : 'Qualivern home'}><i className="brand-mark" aria-hidden="true"/>qualivern<span>.</span></a>;
}

export function ToolLink({ tool, Icon, onClick, activePage }) {
  const active = activePage === tool.page;
  return <a className={'public-tool-link'+(active?' current-service':'')} href={'/#' + tool.page} onClick={onClick} aria-current={active?'page':undefined}>
    <span className="public-tool-icon"><Icon name={tool.icon} size={21}/></span>
    <span><strong>{tool.name}</strong><small>{tool.description}</small></span>
    <Icon name="chevron" size={16}/>
  </a>;
}

function AccountLinks({ Icon, page, close, onLogout, signingOut }) {
  return <div className="site-account-links">
    {[['profile','My profile','document'],['history','Analysis history','history'],['settings','Settings','settings'],['home','Visit website','arrow']].map(([key,label,icon])=><a key={key} href={'/#'+key} aria-current={page===key?'page':undefined} onClick={close}><Icon name={icon} size={17}/><span>{label}</span><Icon name="chevron" size={15}/></a>)}
    <button type="button" onClick={()=>{close();onLogout();}} disabled={signingOut}><Icon name="logout" size={17}/><span>{signingOut?'Signing out…':'Sign out'}</span></button>
  </div>;
}

/** Shared navigation: top-of-page desktop mega menu, compact mobile accordion. */
export function SiteNavigation({ username, workspace = false, route, Icon, panel, setPanel, onLogout, signingOut = false }) {
  const signedIn = !!username;
  const header = useRef(null), lastTrigger = useRef(null);
  const [expanded, setExpanded] = useState(null);
  const serviceActive = serviceGroups.some(group=>group.items.some(item=>item.page===route));
  const accountActive = ['profile','settings'].includes(route);

  function close(restoreFocus = false) {
    setPanel(null);
    if (restoreFocus) requestAnimationFrame(()=>lastTrigger.current?.focus());
  }
  function toggle(kind, event) {
    if(panel===kind){close(true);return;}
    lastTrigger.current=event.currentTarget;
    setExpanded(null);
    setPanel(kind);
  }
  // Link selection always dismisses the panel, even when selecting the same page.
  const navigate = ()=> {close(false);if(panel)requestAnimationFrame(()=>document.querySelector('main[tabindex="-1"]')?.focus());};
  useEffect(()=>{setPanel(null);},[route]);
  useEffect(()=>{
    const query=matchMedia('(max-width: 900px)');
    const resize=()=>setPanel(null);
    query.addEventListener('change',resize);
    return()=>query.removeEventListener('change',resize);
  },[]);
  useEffect(()=>{
    if(!panel)return;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const frame=requestAnimationFrame(()=>header.current?.querySelector(`[data-open-panel="${panel}"] a[href], [data-open-panel="${panel}"] button:not([disabled])`)?.focus());
    function keyboard(event){
      if(event.key==='Escape'){event.preventDefault();close(true);return;}
      if(event.key!=='Tab')return;
      const items=[...header.current.querySelectorAll('a[href], button:not([disabled])')].filter(el=>!el.closest('[inert]') && el.getClientRects().length>0);
      if(event.shiftKey && document.activeElement===items[0]){event.preventDefault();items.at(-1)?.focus();}
      else if(!event.shiftKey && document.activeElement===items.at(-1)){event.preventDefault();items[0]?.focus();}
    }
    document.addEventListener('keydown',keyboard);
    return()=>{cancelAnimationFrame(frame);document.body.style.overflow=previousOverflow;document.removeEventListener('keydown',keyboard);};
  },[panel]);
  const direct=(page,label)=> <a className="site-nav-link" href={'/#'+page} aria-current={route===page?'page':undefined} onClick={navigate}>{label}</a>;

  return <>
    <header className={'site-navbar'+(workspace?' workspace-navbar':'')} ref={header}>
      <div className="site-navbar-inner">
        <Wordmark href={workspace?'#overview':'/#home'}/>
        <nav className="site-primary-nav" aria-label="Main navigation">
          {workspace&&direct('overview','Overview')}
          <button type="button" className={'site-menu-trigger'+(serviceActive?' selected':'')} aria-expanded={panel==='services'} aria-controls="site-services" onClick={event=>toggle('services',event)}>Services<Icon name="down" size={15}/></button>
          {workspace?direct('history','History'):<>{direct('approach','How it works')}<a className="site-nav-link" href="/demo" onClick={navigate}>Try demo</a></>}
        </nav>
        <div className="site-navbar-actions">
          {signedIn?<>
            {!workspace&&<a className="public-button public-button-solid site-workspace-cta" href="/#overview" onClick={navigate}>Workspace<Icon name="arrow" size={16}/></a>}
            <button type="button" className={'site-account-trigger'+(accountActive?' selected':'')} aria-expanded={panel==='account'} aria-controls="site-account" onClick={event=>toggle('account',event)}><span className="account-avatar" aria-hidden="true">{username.charAt(0).toUpperCase()}</span><span className="site-username">{username}</span><Icon name="down" size={15}/></button>
            <a className="site-mobile-user" href="/#profile" aria-label={'My profile: '+username} title={username} onClick={navigate}><span className="account-avatar" aria-hidden="true">{username.charAt(0).toUpperCase()}</span><span className="site-username">{username}</span></a>
          </>:<><a className="site-sign-in" href="/#signin" onClick={navigate}>Sign in</a><a className="public-button public-button-solid site-sign-up" href="/#signup" onClick={navigate}>Get started<Icon name="arrow" size={16}/></a></>}
          <button type="button" className="site-mobile-toggle" aria-label={panel==='mobile'?'Close navigation':'Open navigation'} aria-expanded={panel==='mobile'} aria-controls="site-mobile-menu" onClick={event=>toggle('mobile',event)}><Icon name={panel==='mobile'?'close':'menu'} size={24}/></button>
        </div>
      </div>

      <nav id="site-services" className={'site-mega'+(panel==='services'?' is-open':'')} aria-label="Services" aria-hidden={panel!=='services'} inert={panel!=='services'} data-open-panel="services">
        <div className="site-mega-clip"><div className="site-mega-inner">
          {serviceGroups.map(group=><section className="site-service-group" data-category={group.id} key={group.id}><h2>{group.label}</h2>{group.items.map(item=><ToolLink key={item.page} tool={item} Icon={Icon} activePage={route} onClick={navigate}/>)}</section>)}
        </div></div>
      </nav>

      {signedIn&&<div id="site-account" className={'site-account-panel'+(panel==='account'?' is-open':'')} aria-hidden={panel!=='account'} inert={panel!=='account'} data-open-panel="account">
        <div className="site-account-heading"><span className="account-avatar" aria-hidden="true">{username.charAt(0).toUpperCase()}</span><div><strong>{username}</strong><small>My account</small></div></div>
        <AccountLinks Icon={Icon} page={route} close={navigate} onLogout={onLogout} signingOut={signingOut}/>
      </div>}

      <nav id="site-mobile-menu" className={'site-mobile-menu'+(panel==='mobile'?' is-open':'')} aria-label="Mobile navigation" aria-hidden={panel!=='mobile'} inert={panel!=='mobile'} data-open-panel="mobile">
        <div className="site-mega-clip"><div className="site-mobile-inner">
          {signedIn?<a className="mobile-nav-row" href="/#overview" aria-current={route==='overview'?'page':undefined} onClick={navigate}>Overview<Icon name="arrow" size={17}/></a>:<a className="mobile-nav-row" href="/#home" aria-current={route==='home'?'page':undefined} onClick={navigate}>Home<Icon name="arrow" size={17}/></a>}
          {serviceGroups.map(group=><section className="mobile-service-group" data-category={group.id} key={group.id}><button type="button" className="mobile-nav-row" aria-expanded={expanded===group.id} aria-controls={'mobile-services-'+group.id} onClick={()=>setExpanded(expanded===group.id?null:group.id)}>{group.label}<Icon name="down" size={19}/></button><div id={'mobile-services-'+group.id} className="mobile-service-items" hidden={expanded!==group.id}>{group.items.map(item=><ToolLink key={item.page} tool={item} Icon={Icon} activePage={route} onClick={navigate}/>)}</div></section>)}
          {signedIn?<section className="mobile-service-group"><button type="button" className="mobile-nav-row" aria-expanded={expanded==='account'} aria-controls="mobile-account-links" onClick={()=>setExpanded(expanded==='account'?null:'account')}>My account<Icon name="down" size={19}/></button><div id="mobile-account-links" hidden={expanded!=='account'}><AccountLinks Icon={Icon} page={route} close={navigate} onLogout={onLogout} signingOut={signingOut}/></div></section>:<><a className="mobile-nav-row" href="/#approach" onClick={navigate}>How it works<Icon name="arrow" size={17}/></a><a className="mobile-nav-row" href="/#platform" onClick={navigate}>Explore tools<Icon name="arrow" size={17}/></a><a className="mobile-nav-row" href="/demo" onClick={navigate}>Try a demo<Icon name="arrow" size={17}/></a><a className="public-button public-button-solid mobile-sign-up" href="/#signup" onClick={navigate}>Create an account<Icon name="arrow" size={17}/></a></>}
        </div></div>
      </nav>
    </header>
    {panel&&<button type="button" className="site-nav-backdrop" aria-label="Close navigation" tabIndex={-1} onClick={()=>close(true)}/>}
  </>;
}
