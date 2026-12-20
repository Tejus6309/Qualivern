import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceGroups, workspaceLinks, workspaceTitles, landingHighlights } from '../web/src/navigation.mjs';
import { readSiteRoute } from '../web/src/site-routes.mjs';

const existingRoutes = ['overview','profile','resumes','ats','analysis','jobs','comparison','tracker','gap','roadmap','interview','copilot','tailor','history','settings'];

test('the shared navigation covers every existing workspace route exactly once', () => {
  const links = [...serviceGroups.flatMap(group => group.items), ...workspaceLinks];
  assert.equal(links.length, existingRoutes.length);
  assert.deepEqual(new Set(links.map(link => link.page)), new Set(existingRoutes));
  for (const link of links) {
    assert.equal(readSiteRoute('/', '#' + link.page, Object.keys(workspaceTitles)), link.page);
    assert.equal(workspaceTitles[link.page], link.name);
  }
});

test('service categories use unique identifiers and actionable descriptions', () => {
  assert.equal(new Set(serviceGroups.map(group=>group.id)).size, serviceGroups.length);
  for (const group of serviceGroups) {
    assert(group.label && group.items.length > 0);
    for (const item of group.items) assert(item.name && item.icon && item.description);
  }
  assert.equal(landingHighlights.length, 6);
  assert(landingHighlights.every(item => workspaceTitles[item.page] === item.name));
});
