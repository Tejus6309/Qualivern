import test from 'node:test';
import assert from 'node:assert/strict';
import { readSiteRoute } from '../web/src/site-routes.mjs';

const workspace = ['overview', 'analysis', 'ats', 'profile', 'jobs'];

test('public landing and authentication hashes are distinct from workspace routes', () => {
  assert.equal(readSiteRoute('/', '', workspace), '');
  for (const route of ['home', 'platform', 'approach', 'signin', 'signup', ...workspace]) {
    assert.equal(readSiteRoute('/', '#' + route, workspace), route);
  }
});

test('legacy workspace hash resolves to analysis and unknown locations show 404', () => {
  assert.equal(readSiteRoute('/', '#workspace', workspace), 'analysis');
  assert.equal(readSiteRoute('/', '#not-a-page', workspace), 'not-found');
  assert.equal(readSiteRoute('/missing', '#home', workspace), 'not-found');
});
