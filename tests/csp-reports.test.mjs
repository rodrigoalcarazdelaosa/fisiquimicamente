import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../workers/csp-reports/src/index.mjs';

const PREVIEW_ORIGIN = 'https://dev.fisiquimicamente.com';
const ENDPOINT = 'https://reports.example.test/csp-reports';

function send(body, type = 'application/reports+json', origin = PREVIEW_ORIGIN) {
  const headers = { 'Content-Type': type };
  if (origin) headers.Origin = origin;
  return worker.fetch(new Request(ENDPOINT, {
    method: 'POST', headers, body: JSON.stringify(body),
  }), { PREVIEW_ORIGIN });
}

test('records only the effective directive and destination origin for preview reports', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const body = {
    documentURL: `${PREVIEW_ORIGIN}/apuntes/?q=synthetic#example`,
    effectiveDirective: 'connect-src',
    disposition: 'report',
    blockedURL: 'https://embed.example.test/api?context=synthetic#example',
    referrer: 'https://referrer.example.test/private',
    sample: 'synthetic sample',
  };
  const response = await send([
    { type: 'csp-violation', body },
    { type: 'csp-violation', body: { ...body, documentURL: 'https://fisiquimicamente.com/' } },
    { type: 'csp-violation', body: { ...body, effectiveDirective: 'script-src' } },
    { type: 'csp-violation', body: { ...body, disposition: 'enforce' } },
    { type: 'deprecation', body },
    null,
  ]);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), PREVIEW_ORIGIN);
  assert.deepEqual(log.mock.calls.map(({ arguments: [arg] }) => JSON.parse(arg)), [{
    event: 'csp_preview_report', directive: 'connect-src', destination: 'https://embed.example.test',
  }]);
});

test('handles a legacy report without retaining the contents of a data URI', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const response = await send({
    'csp-report': {
      'document-uri': PREVIEW_ORIGIN,
      'violated-directive': "frame-src 'self'",
      'blocked-uri': 'data:text/plain,synthetic',
      disposition: 'report',
    },
  }, 'application/csp-report', null);
  assert.equal(response.status, 204);
  assert.deepEqual(log.mock.calls.map(({ arguments: [arg] }) => JSON.parse(arg)), [{
    event: 'csp_preview_report', directive: 'frame-src', destination: 'data:',
  }]);
});

test('handles a single Reporting API envelope sent with the legacy media type', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const response = await send({
    type: 'csp-violation',
    url: PREVIEW_ORIGIN,
    body: {
      documentURL: PREVIEW_ORIGIN,
      effectiveDirective: 'frame-src',
      blockedURL: 'https://embed.example.test/frame',
      disposition: 'report',
    },
  }, 'application/csp-report');
  assert.equal(response.status, 204);
  assert.deepEqual(log.mock.calls.map(({ arguments: [arg] }) => JSON.parse(arg)), [{
    event: 'csp_preview_report', directive: 'frame-src', destination: 'https://embed.example.test',
  }]);
});

test('handles the preview preflight and rejects other origins and HTTP methods', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const preflight = await worker.fetch(new Request(ENDPOINT, {
    method: 'OPTIONS', headers: { Origin: PREVIEW_ORIGIN },
  }), { PREVIEW_ORIGIN });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), PREVIEW_ORIGIN);
  assert.equal((await send([], 'application/reports+json', 'https://other.example.test')).status, 403);
  assert.equal((await worker.fetch(new Request(ENDPOINT), { PREVIEW_ORIGIN })).status, 405);
  assert.equal((await send({}, 'application/json')).status, 415);
  assert.equal((await send(null)).status, 400);
  assert.equal(log.mock.callCount(), 0);
});

test('caps the number of reports logged and rejects a body above the byte limit', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const report = { type: 'csp-violation', body: {
    documentURL: PREVIEW_ORIGIN, disposition: 'report',
    effectiveDirective: 'frame-src', blockedURL: 'https://embed.example.test/',
  } };
  assert.equal((await send(Array.from({ length: 40 }, () => report))).status, 204);
  assert.equal(log.mock.callCount(), 32);
  assert.equal((await send([{ ...report, padding: 'x'.repeat(65_536) }])).status, 413);
  assert.equal(log.mock.callCount(), 32);
});
