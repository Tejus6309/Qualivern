import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspaceTitles } from '../web/src/navigation.mjs';
import { needsWorkspaceData, initialCareerRecordKind } from '../web/src/workspace-loading.mjs';

test('settings and history do not load resume and job selectors', () => {
  for (const page of Object.keys(workspaceTitles)) {
    assert.equal(needsWorkspaceData(page), !['settings', 'history'].includes(page), page);
  }
});

test('only the profile and tracker need career records on entry', () => {
  for (const page of Object.keys(workspaceTitles)) {
    const expected = page === 'profile' ? 'profile' : page === 'tracker' ? 'applications' : null;
    assert.equal(initialCareerRecordKind(page), expected, page);
  }
});
