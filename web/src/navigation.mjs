// One source of truth for service labels, routes and descriptions. The public
// site and signed-in workspace share these same destinations.
export const serviceGroups = [
  { id: 'resume', label: 'Resume & profile', items: [
    { page: 'resumes', name: 'My resumes', icon: 'document', description: 'Upload, edit and manage your resumes.' },
    { page: 'ats', name: 'ATS readiness', icon: 'shield', description: 'Check formatting and parser compatibility.' },
    { page: 'tailor', name: 'Resume tailoring', icon: 'document', description: 'Refine your resume for a specific role.' },
    { page: 'profile', name: 'My profile', icon: 'document', description: 'Build a record of your professional experience.' },
  ] },
  { id: 'jobs', label: 'Jobs & applications', items: [
    { page: 'jobs', name: 'Job explorer', icon: 'briefcase', description: 'Import and organize real job listings.' },
    { page: 'analysis', name: 'Job match', icon: 'scan', description: 'Compare your resume with job requirements.' },
    { page: 'comparison', name: 'Compare jobs', icon: 'compare', description: 'Evaluate your fit across several roles.' },
    { page: 'tracker', name: 'Application tracker', icon: 'list', description: 'Organize applications and follow-ups.' },
  ] },
  { id: 'career', label: 'Career development', items: [
    { page: 'gap', name: 'Skill gaps', icon: 'target', description: 'Identify the qualifications to strengthen.' },
    { page: 'roadmap', name: 'Career roadmap', icon: 'chart', description: 'Plan practical steps toward your goals.' },
    { page: 'interview', name: 'Interview preparation', icon: 'spark', description: 'Prepare for questions about a real role.' },
    { page: 'copilot', name: 'Career copilot', icon: 'spark', description: 'Get guidance grounded in your experience.' },
  ] },
];

export const workspaceLinks = [
  { page: 'overview', name: 'Overview', icon: 'grid' },
  { page: 'history', name: 'Analysis history', icon: 'history' },
  { page: 'settings', name: 'Settings', icon: 'settings' },
];

export const workspaceTitles = Object.fromEntries([
  ...workspaceLinks,
  ...serviceGroups.flatMap(group => group.items),
].map(item => [item.page, item.name]));

export const landingHighlights = serviceGroups.flatMap(group => group.items)
  .filter(item => ['ats', 'analysis', 'jobs', 'gap', 'tracker', 'profile'].includes(item.page));
