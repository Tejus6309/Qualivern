export const sampleResume = {
  name:'Tejus Pathania', role:'Junior frontend developer',
  text:'Tejus Pathania\nJunior frontend developer\ntejus@example.invalid\n\nEXPERIENCE\nFrontend intern — Orchard Studio (2025)\nBuilt accessible React components and tested keyboard navigation.\nImplemented responsive layouts using CSS Grid and JavaScript.\n\nPROJECTS\nPortfolio dashboard — React, JavaScript, Git\nCreated a responsive dashboard from a public JSON API.\n\nEDUCATION\nBSc Computer Science, 2025\n\nSKILLS\nReact, JavaScript, CSS, Git, accessibility'
};
export const demoJobs = [
 {title:'Frontend developer',company:'Fictional company · Northline Studio',description:'Build responsive React interfaces and collaborate using Git. Required: React, JavaScript, CSS and accessibility. Preferred: TypeScript and automated browser testing.',requirements:[
 ['React','required','exact','Built accessible React components','Continue to highlight your component experience.'],
 ['JavaScript','required','exact','Implemented responsive layouts using CSS Grid and JavaScript','Describe a specific interaction you implemented.'],
 ['CSS','required','exact','Implemented responsive layouts using CSS Grid and JavaScript','Show the responsive layout in your portfolio.'],
 ['Accessibility','required','exact','tested keyboard navigation','Add the actual accessibility checks you performed.'],
 ['TypeScript','preferred','unverified','','Build a small typed React component and document what you learn.'],
 ['Automated browser testing','preferred','unverified','','Write a browser test for a real interaction.'] ]},
 {title:'UI engineer',company:'Fictional company · Studio Birch',description:'Develop accessible React interfaces with TypeScript. Required: React, accessibility and TypeScript. Preferred: Git, responsive CSS and browser testing.',requirements:[
 ['React','required','exact','Built accessible React components','Highlight a concrete component.'],
 ['Accessibility','required','exact','tested keyboard navigation','Document specific keyboard checks.'],
 ['TypeScript','required','unverified','','Implement a typed component before claiming this skill.'],
 ['Git','preferred','exact','Portfolio dashboard — React, JavaScript, Git','Show your repository workflow.'],
 ['Responsive CSS','preferred','exact','Implemented responsive layouts using CSS Grid and JavaScript','Include a responsive project.'],
 ['Browser testing','preferred','unverified','','Write and run an automated browser test.'] ]}
];
export function demoAlignment(job){
 const weights={required:3,preferred:1};
 const total=job.requirements.reduce((n,[,p])=>n+weights[p],0);
 const earned=job.requirements.reduce((n,[,p,status])=>n+weights[p]*(status==='exact'?1:status==='transferable'?.35:0),0);
 return {score:Math.round(earned/total*100),required:job.requirements.filter(r=>r[1]==='required').length,confirmed:job.requirements.filter(r=>r[1]==='required'&&r[2]==='exact').length,gaps:job.requirements.filter(r=>r[2]!=='exact')};
}
export function demoReadiness(text=sampleResume.text){
 const checks=[
 ['Contact information',/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(text),'A contact address is present.'],
 ['Experience section',/^EXPERIENCE$/m.test(text),'Experience has an explicit heading.'],
 ['Education section',/^EDUCATION$/m.test(text),'Education has an explicit heading.'],
 ['Skills section',/^SKILLS$/m.test(text),'Skills are identified in a named section.'],
 ['Quantified accomplishments',/\b\d+\s*(?:%|users|customers|hours)\b/i.test(text),'No measurable outcome stated. Add one only if verifiable.']
 ];
 return {score:Math.round(100*checks.filter(c=>c[1]).length/checks.length),checks};
}
