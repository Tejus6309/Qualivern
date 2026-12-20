import {renderToString} from 'react-dom/server';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import CareerApp from './CareerApp.jsx';
import {publicPages} from './public-pages.mjs';

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function renderPages(webDirectory, origin='https://qualivern.onrender.com'){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.pathname!=='/'||base.username||base.password||base.search||base.hash)throw new Error('Use an HTTPS canonical origin.');
 origin=base.origin;
 const source=readFileSync(join(webDirectory,'index.html'),'utf8'), directory=join(webDirectory,'public');
 mkdirSync(directory,{recursive:true});
 const pages={home:{title:'Qualivern | Career intelligence, resume analysis and job matching',description:'Check your resume, match real job requirements, and plan your next career move. Explore a fictional example without an account.'},demo:{title:'Interactive career intelligence demo | Qualivern',description:'Try fictional ATS, job match, skill-gap, resume tailoring and career planning examples without an account.'},...Object.fromEntries(Object.entries(publicPages).map(([slug,p])=>[slug,{title:p.title+' | Qualivern',description:p.description}]))};
 const paths=[];
 for(const [route,metadata] of Object.entries(pages)){
   const path=route==='home'?'/':'/'+route,canonical=origin+path; paths.push(canonical);
   const html=source.replace(/<title>.*?<\/title>/s,'<title>'+escape(metadata.title)+'</title>')
     .replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+escape(metadata.description)+'">')
     .replace(/<meta property="og:title"[^>]*>/,'<meta property="og:title" content="'+escape(metadata.title)+'">')
     .replace(/<meta property="og:description"[^>]*>/,'<meta property="og:description" content="'+escape(metadata.description)+'">')
     .replace('</head>', '<link rel="canonical" href="'+escape(canonical)+'"><meta property="og:url" content="'+escape(canonical)+'"><meta property="og:image" content="'+escape(origin+'/qualivern-hero.jpg')+'"><meta name="twitter:card" content="summary_large_image"></head>')
     .replace('<div id="root"></div>','<div id="root" data-prerendered="'+route+'">'+renderToString(<CareerApp initialRoute={route}/>)+'</div>');
   writeFileSync(join(directory,route+'.html'),html);
 }
 writeFileSync(join(directory,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(url=>'<url><loc>'+escape(url)+'</loc></url>').join('')+'</urlset>');
 writeFileSync(join(directory,'robots.txt'),'User-agent: *\nAllow: /\nDisallow: /session\nDisallow: /career$\nDisallow: /career?\nDisallow: /career-export\nDisallow: /history\nDisallow: /workspace\nSitemap: '+origin+'/sitemap.xml\n');
}
