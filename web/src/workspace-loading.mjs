// Settings and analysis history do not use the resume/job selectors.
export function needsWorkspaceData(page) {
  return page !== 'settings' && page !== 'history';
}

// AI tools receive their guidance from the generation endpoint. Their
// previous sessions are optional and should only load when requested.
export function initialCareerRecordKind(page) {
  if (page === 'profile') return 'profile';
  if (page === 'tracker') return 'applications';
  return null;
}
