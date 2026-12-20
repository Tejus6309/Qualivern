import { useEffect, useRef, useState } from 'react';

const tools = [
  { name: 'Resume readiness', description: 'Find formatting and ATS parsing risks.', page: 'ats', icon: 'shield' },
  { name: 'Job compatibility', description: 'Compare your experience with real requirements.', page: 'analysis', icon: 'compare' },
  { name: 'Job explorer', description: 'Import and organize opportunities.', page: 'jobs', icon: 'briefcase' },
  { name: 'Career development', description: 'Identify skill gaps and practical next steps.', page: 'gap', icon: 'target' },
  { name: 'Application tracker', description: 'Keep your applications organized.', page: 'tracker', icon: 'list' },
  { name: 'Career profile', description: 'Build a record of your skills and experience.', page: 'profile', icon: 'document' },
];

export function Wordmark({ href = '#home' }) {
  return <a className="editorial-wordmark" href={href} aria-label="Qualivern home">qualivern<span>.</span></a>;
}

function ToolLink({ tool, Icon, onClick }) {
  return <a className="public-tool-link" href={'#' + tool.page} onClick={onClick}>
    <span className="public-tool-icon"><Icon name={tool.icon} size={23}/></span>
    <span><strong>{tool.name}</strong><small>{tool.description}</small></span>
    <Icon name="chevron" size={16}/>
  </a>;
}

function PublicHeader({ signedIn, route, Icon, themeSwitch, menu, setMenu }) {
  const header = useRef(null), toggle = useRef(null);
  useEffect(() => { setMenu(false); }, [route]);
  useEffect(() => {
    if (!menu) return;
    function dismiss(event) { if (!header.current?.contains(event.target)) setMenu(false); }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function keyboard(event) {
      if (event.key === 'Escape') { setMenu(false); toggle.current?.focus(); }
      if (event.key === 'Tab') {
        const items = [...header.current.querySelectorAll('a[href], button:not([disabled])')].filter(el => el.getClientRects().length > 0);
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
      }
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', keyboard);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', keyboard); };
  }, [menu]);
  const close = () => setMenu(false);
  return <>
    <header className="public-header" ref={header}>
      <div className="public-header-inner"><Wordmark/>
        <nav className="public-nav" aria-label="Main navigation">
          <button ref={toggle} type="button" className={'public-menu-toggle'+(menu?' is-open':'')} aria-expanded={menu} aria-controls="public-menu" onClick={()=>setMenu(!menu)}><span>Platform</span><Icon name="down" size={15}/><span className="mobile-menu-label">{menu?'Close':'Menu'}</span><Icon name={menu?'close':'menu'} size={23} className="mobile-menu-icon"/></button>
          <a href="#approach" onClick={close}>How it works</a>
          <a href="#platform" onClick={close}>Explore tools</a>
        </nav>
        <div className="public-header-actions">{themeSwitch}{!signedIn&&<a className="public-sign-in" href="#signin">Sign in</a>}<a className="public-button public-button-solid header-cta" href={signedIn?'#overview':'#signup'}>{signedIn?'Workspace':'Get started'}<Icon name="arrow" size={16}/></a></div>
      </div>
      <div className={'public-megamenu'+(menu?' open':'')} id="public-menu" inert={!menu} aria-hidden={!menu}>
        <div className="public-menu-inner"><div className="public-menu-group"><h2>Resume & opportunities</h2>{tools.slice(0,3).map(tool=><ToolLink key={tool.page} tool={tool} Icon={Icon} onClick={close}/>)}</div><div className="public-menu-group"><h2>Build your career</h2>{tools.slice(3).map(tool=><ToolLink key={tool.page} tool={tool} Icon={Icon} onClick={close}/>)}</div><div className="menu-feature"><img src="/qualivern-hero.jpg" alt="" width="1312" height="1199"/><p>Make your next move a considered one.</p><a href="#approach" onClick={close}>See how it works <Icon name="arrow" size={15}/></a></div>
          <div className="mobile-menu-actions"><a href="#approach" onClick={close}>How it works <Icon name="arrow" size={17}/></a><a href="#platform" onClick={close}>Explore tools <Icon name="arrow" size={17}/></a>{!signedIn&&<a href="#signin" onClick={close}>Sign in <Icon name="arrow" size={17}/></a>}<a className="public-button public-button-solid" href={signedIn?'#overview':'#signup'} onClick={close}>{signedIn?'Open workspace':'Create an account'}<Icon name="arrow" size={17}/></a></div>
        </div>
      </div>
    </header>
    {menu&&<button className="public-menu-backdrop" aria-label="Close navigation" tabIndex={-1} onClick={close}/>}
  </>;
}

export function Landing({ signedIn, route, Icon, themeSwitch }) {
  const cta = signedIn ? '#overview' : '#signup';
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (route === 'platform' || route === 'approach') document.getElementById(route)?.scrollIntoView({block:'start'});
    else window.scrollTo({top:0,behavior:'instant'});
  }, [route]);
  return <div className="public-site">
    <a className="skip-link" href="#landing-main" onClick={e=>{e.preventDefault();document.getElementById('landing-main')?.focus();}}>Skip to content</a>
    <PublicHeader signedIn={signedIn} route={route} Icon={Icon} themeSwitch={themeSwitch} menu={menu} setMenu={setMenu}/>
    <main id="landing-main" tabIndex={-1} inert={menu}>
      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="hero-type"><div className="hero-eyebrow"><span className="editorial-mark"/> Career intelligence, made personal.</div><h1 id="hero-title">qualivern<span>.</span></h1></div>
        <div className="hero-photo"><img src="/qualivern-hero.jpg" width="1312" height="1199" alt="A charcoal portfolio and carefully arranged resume documents on terracotta stone" fetchPriority="high"/></div>
        <div className="hero-copy"><h2>Make your<br className="desktop-break"/> next move count.</h2><p>Understand what your resume says about you, see how you compare with real job requirements, and take the next step with confidence.</p><div className="hero-actions"><a className="public-button public-button-solid" href={cta}>{signedIn?'Open workspace':'Get started'}<Icon name="arrow" size={19}/></a><a className="public-button public-button-outline" href="#platform">Explore the platform<Icon name="down" size={17}/></a></div></div>
      </section>
      <section id="platform" className="public-section platform-section"><div className="section-intro"><p className="public-section-label">The platform</p><div><h2>Less guesswork.<br/>More direction.</h2><p>One place to make sense of your experience, explore roles, and prepare for the opportunities that matter to you.</p></div></div><div className="platform-tools">{tools.map(tool=><ToolLink key={tool.page} tool={tool} Icon={Icon}/>)}</div></section>
      <section id="approach" className="public-section approach-section"><div className="section-intro"><p className="public-section-label">How it works</p><div><h2>Start with what<br/>you already have.</h2><p>Your resume is the starting point. Qualivern helps you turn it into a clearer, more practical career plan.</p></div></div><div className="approach-grid">{[
        ['Upload your resume','Use a PDF, DOCX or pasted text to build your career profile.','upload'],
        ['Bring a role into focus','Import a supported job listing or paste the description to compare qualifications.','scan'],
        ['Act on the evidence','Review matched and missing requirements, check document readiness, and plan your improvements.','target'],
      ].map(([title,description,icon])=><article key={title}><Icon name={icon} size={30}/><h3>{title}</h3><p>{description}</p></article>)}</div><p className="public-disclaimer"><Icon name="shield" size={18}/> Readiness and match scores are estimates, not hiring guarantees.</p></section>
      <section className="public-final"><h2>Your next chapter<br/>starts here<span>.</span></h2><a className="public-button public-button-solid" href={cta}>{signedIn?'Open your workspace':'Create your account'}<Icon name="arrow" size={20}/></a></section>
    </main>
    <footer className="public-footer" inert={menu}><Wordmark/><span>Career intelligence built around you.</span><div><a href="#platform">Platform</a><a href="#approach">How it works</a><a href={signedIn?'#overview':'#signin'}>{signedIn?'Workspace':'Sign in'}</a></div></footer>
  </div>;
}

export function NotFound({ signedIn, Icon }) {
  return <main className="missing-page"><Wordmark href="/"/><div className="missing-inner"><div className="missing-number" aria-hidden="true">4<span><span className="missing-fold"/></span>4</div><p className="sr-only">Error 404</p><h1>Not quite where you're headed.</h1><p>This page may have moved, or the link may be incomplete. Let's get you back on track.</p><a className="public-button public-button-outline" href={signedIn?'/#overview':'/'}>Back to {signedIn?'workspace':'home'}<Icon name="arrow" size={18}/></a></div></main>;
}
