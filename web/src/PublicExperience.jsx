import { useEffect, useState } from 'react';
import { SiteNavigation, ToolLink, Wordmark } from './SiteNavigation.jsx';
import { serviceGroups } from './navigation.mjs';
import { ProductDemo } from './ProductDemo.jsx';
import { publicPages, publicToolSlugs } from './public-pages.mjs';

function PublicFooter({signedIn,panel}) {
  return <footer className="public-footer public-footer-expanded" inert={!!panel}><div><Wordmark href="/"/><p>Evidence-based career intelligence.</p></div><div className="footer-links"><strong>Explore</strong>{publicToolSlugs.map(slug=><a key={slug} href={'/'+slug}>{publicPages[slug].title}</a>)}</div><div className="footer-links"><strong>Resources</strong><a href="/demo">Try a demo</a><a href="/methodology">How scores work</a><a href="/support">Help &amp; FAQ</a><a href="/privacy">Privacy &amp; data</a><a href="/terms">Terms of use</a><a href={signedIn?'/#overview':'/#signin'}>{signedIn?'Workspace':'Sign in'}</a></div></footer>;
}

export function PublicPage({route,username,Icon,onLogout,signingOut}) {
  const [panel,setPanel]=useState(null), info=publicPages[route];
  return <div className="public-site"><a className="skip-link" href="#public-main">Skip to content</a><SiteNavigation username={username} route={route} Icon={Icon} panel={panel} setPanel={setPanel} onLogout={onLogout} signingOut={signingOut}/>
    <main id="public-main" tabIndex={-1} inert={!!panel} className="public-info"><a className="text-link" href="/">← Back to home</a>
    {route==='demo'?<><div className="info-intro"><p className="identity-eyebrow"><span className="editorial-mark"/>Explore without registering</p><h1>See what your next move could look like.</h1><p>Explore a fictional resume and two example jobs. Select an analysis, inspect the evidence, and try the workflow. Nothing is saved or sent to an AI provider.</p></div><ProductDemo Icon={Icon}/></>:<><div className="info-intro"><p className="identity-eyebrow"><span className="editorial-mark"/>{info.title}</p><h1>{info.heading}</h1><p>{info.description}</p>{info.tool&&<div className="hero-actions"><a className="public-button public-button-solid" href={'/#'+info.tool}>Open tool <Icon name="arrow" size={18}/></a><a className="public-button public-button-outline" href="/demo">Try a demo</a></div>}</div><div className="info-sections">{info.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}</div>{route==='support'&&<a className="public-button public-button-outline support-link" href="https://github.com/Tejus6309/SmartResumeAnalyzer/issues" target="_blank" rel="noreferrer">Open project issue tracker <Icon name="arrow" size={17}/></a>}{info.tool&&<section className="info-related"><h2>Related career tools</h2><div>{publicToolSlugs.filter(s=>s!==route).map(s=><a key={s} href={'/'+s}>{publicPages[s].title}<Icon name="arrow" size={16}/></a>)}</div></section>}</>}
    </main><PublicFooter signedIn={!!username} panel={panel}/></div>;
}

const featuredPaths = [
  { id: 'resume', title: 'Build a stronger resume', icon: 'document', pages: ['ats', 'profile'] },
  { id: 'jobs', title: 'Find your best-fit roles', icon: 'target', pages: ['jobs', 'analysis'] },
  { id: 'career', title: 'Prepare for what’s next', icon: 'spark', pages: ['gap', 'interview'] },
];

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
      <section className="landing-hero identity-hero" aria-labelledby="hero-title">
        <div className="identity-hero-copy">
          <p className="identity-eyebrow"><span className="editorial-mark"/>Career intelligence</p>
          <h1 id="hero-title">Find your fit.<br/><em>Make it count.</em></h1>
          <p className="identity-hero-description">Analyze your resume, compare real job requirements, and turn your skill gaps into a practical plan for your next opportunity.</p>
          <div className="hero-actions">
            <a className="public-button public-button-solid" href={cta}>{signedIn?'Open workspace':'Get started'}<Icon name="arrow" size={20}/></a>
            <a className="public-button public-button-outline" href="/demo">Try a demo<Icon name="arrow" size={17}/></a>
          </div>
          <div className="identity-hero-links" aria-label="Popular tools">
            <a href="/ats-checker"><Icon name="shield" size={17}/>Check your resume</a>
            <a href="/job-match"><Icon name="target" size={17}/>Match a job</a>
          </div>
        </div>
        <ProductDemo compact Icon={Icon}/>
      </section>
      <section className="public-section editorial-proof"><div><p className="identity-eyebrow"><span className="editorial-mark"/>Evidence, not promises</p><h2>Readable is different from qualified.</h2><p>ATS readiness examines how your document can be parsed. Job compatibility compares your experience with the requirements of a specific role. Qualivern keeps those assessments separate so you know what to improve.</p><a className="public-button public-button-outline" href="/methodology">Understand the methodology <Icon name="arrow" size={17}/></a></div><img src="/qualivern-hero.jpg" width="1200" height="900" alt="Cream resume documents with a vermilion arrow on a royal blue studio surface" loading="lazy" decoding="async"/></section>
      <section id="platform" className="public-section platform-section">
        <div className="identity-section-intro"><h2>What’s your<br/><em>next move?</em></h2><p>Start wherever you need help. Your resume, job listings, and career insights stay connected in one workspace.</p></div>
        <div className="pathway-grid">
          {featuredPaths.map(path=>{
            const group=serviceGroups.find(item=>item.id===path.id);
            return <section className="pathway" data-category={path.id} key={path.id}>
              <div className="pathway-header"><Icon name={path.icon} size={32}/><div><p>{group.label}</p><h3>{path.title}</h3></div></div>
              <div className="pathway-links">{path.pages.map(page=><ToolLink key={page} tool={group.items.find(item=>item.page===page)} Icon={Icon}/>)}</div>
            </section>;
          })}
        </div>
      </section>
      <section id="approach" className="public-section approach-section"><div className="section-intro"><p className="public-section-label">How it works</p><div><h2>Start with what<br/>you already have.</h2><p>Your resume is the starting point. Qualivern helps you turn it into a clearer, more practical career plan.</p></div></div><div className="approach-grid">{[
        ['Upload your resume','Use a PDF, DOCX or pasted text to build your career profile.','upload'],
        ['Bring a role into focus','Import a supported job listing or paste the description to compare qualifications.','scan'],
        ['Act on the evidence','Review matched and missing requirements, check document readiness, and plan your improvements.','target'],
      ].map(([title,description,icon])=><article key={title}><Icon name={icon} size={30}/><h3>{title}</h3><p>{description}</p></article>)}</div><p className="public-disclaimer"><Icon name="shield" size={18}/> Readiness and match scores are estimates, not hiring guarantees.</p></section>
      <section className="public-final"><h2>Your next chapter<br/>starts here<span>.</span></h2><a className="public-button public-button-solid" href={cta}>{signedIn?'Open your workspace':'Create your account'}<Icon name="arrow" size={20}/></a></section>
    </main>
    <PublicFooter signedIn={signedIn} panel={panel}/>
  </div>;
}

export function NotFound({ signedIn, Icon }) {
  return <main className="missing-page"><Wordmark href="/"/><div className="missing-inner"><div className="missing-number" aria-hidden="true">4<span><span className="missing-fold"/></span>4</div><p className="sr-only">Error 404</p><h1>Not quite where you're headed.</h1><p>This page may have moved, or the link may be incomplete. Let's get you back on track.</p><a className="public-button public-button-outline" href={signedIn?'/#overview':'/'}>Back to {signedIn?'workspace':'home'}<Icon name="arrow" size={18}/></a></div></main>;
}
