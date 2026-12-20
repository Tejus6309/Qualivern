import { useEffect, useState } from 'react';
import { SiteNavigation, ToolLink, Wordmark } from './SiteNavigation.jsx';
import { landingHighlights } from './navigation.mjs';

export function Landing({ username, route, Icon, onLogout, signingOut }) {
  const signedIn = !!username;
  const cta = signedIn ? '#overview' : '#signup';
  const [panel, setPanel] = useState(null);
  useEffect(() => {
    if (route === 'platform' || route === 'approach') document.getElementById(route)?.scrollIntoView({block:'start'});
    else window.scrollTo({top:0,behavior:'instant'});
  }, [route]);
  return <div className="public-site">
    <a className="skip-link" href="#landing-main" onClick={e=>{e.preventDefault();document.getElementById('landing-main')?.focus();}}>Skip to content</a>
    <SiteNavigation username={username} route={route} Icon={Icon} panel={panel} setPanel={setPanel} onLogout={onLogout} signingOut={signingOut}/>
    <main id="landing-main" tabIndex={-1} inert={!!panel}>
      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="hero-type"><div className="hero-eyebrow"><span className="editorial-mark"/> Career intelligence, made personal.</div><h1 id="hero-title">qualivern<span>.</span></h1></div>
        <div className="hero-photo"><img src="/qualivern-hero.jpg" width="1312" height="1199" alt="A charcoal portfolio and carefully arranged resume documents on terracotta stone" fetchPriority="high"/></div>
        <div className="hero-copy"><h2>Make your<br className="desktop-break"/> next move count.</h2><p>Understand what your resume says about you, see how you compare with real job requirements, and take the next step with confidence.</p><div className="hero-actions"><a className="public-button public-button-solid" href={cta}>{signedIn?'Open workspace':'Get started'}<Icon name="arrow" size={19}/></a><a className="public-button public-button-outline" href="#platform">Explore the platform<Icon name="down" size={17}/></a></div></div>
      </section>
      <section id="platform" className="public-section platform-section"><div className="section-intro"><p className="public-section-label">The platform</p><div><h2>Less guesswork.<br/>More direction.</h2><p>One place to make sense of your experience, explore roles, and prepare for the opportunities that matter to you.</p></div></div><div className="platform-tools">{landingHighlights.map(tool=><ToolLink key={tool.page} tool={tool} Icon={Icon}/>)}</div></section>
      <section id="approach" className="public-section approach-section"><div className="section-intro"><p className="public-section-label">How it works</p><div><h2>Start with what<br/>you already have.</h2><p>Your resume is the starting point. Qualivern helps you turn it into a clearer, more practical career plan.</p></div></div><div className="approach-grid">{[
        ['Upload your resume','Use a PDF, DOCX or pasted text to build your career profile.','upload'],
        ['Bring a role into focus','Import a supported job listing or paste the description to compare qualifications.','scan'],
        ['Act on the evidence','Review matched and missing requirements, check document readiness, and plan your improvements.','target'],
      ].map(([title,description,icon])=><article key={title}><Icon name={icon} size={30}/><h3>{title}</h3><p>{description}</p></article>)}</div><p className="public-disclaimer"><Icon name="shield" size={18}/> Readiness and match scores are estimates, not hiring guarantees.</p></section>
      <section className="public-final"><h2>Your next chapter<br/>starts here<span>.</span></h2><a className="public-button public-button-solid" href={cta}>{signedIn?'Open your workspace':'Create your account'}<Icon name="arrow" size={20}/></a></section>
    </main>
    <footer className="public-footer" inert={!!panel}><Wordmark/><span>Career intelligence built around you.</span><div><a href="#platform">Platform</a><a href="#approach">How it works</a><a href={signedIn?'#overview':'#signin'}>{signedIn?'Workspace':'Sign in'}</a></div></footer>
  </div>;
}

export function NotFound({ signedIn, Icon }) {
  return <main className="missing-page"><Wordmark href="/"/><div className="missing-inner"><div className="missing-number" aria-hidden="true">4<span><span className="missing-fold"/></span>4</div><p className="sr-only">Error 404</p><h1>Not quite where you're headed.</h1><p>This page may have moved, or the link may be incomplete. Let's get you back on track.</p><a className="public-button public-button-outline" href={signedIn?'/#overview':'/'}>Back to {signedIn?'workspace':'home'}<Icon name="arrow" size={18}/></a></div></main>;
}
