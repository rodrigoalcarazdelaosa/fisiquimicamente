const MAX_BODY_BYTES = 64 * 1024;
const MAX_REPORTS = 32;
const DIRECTIVES = new Set(['connect-src', 'frame-src']);

async function readReports(request) {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    bytes += value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function url(value) {
  if (typeof value !== 'string') return null;
  try { return new URL(value); } catch { return null; }
}

function destination(value) {
  const target = url(value);
  if (target?.protocol === 'https:' || target?.protocol === 'http:') return target.origin;
  if (['blob:', 'data:', 'about:'].includes(target?.protocol)) return target.protocol;
  return 'other';
}

function summarize(report, previewOrigin) {
  const document = url(report?.documentURL ?? report?.['document-uri']);
  const effective = report?.effectiveDirective ?? report?.['effective-directive'] ?? report?.['violated-directive'];
  const directive = typeof effective === 'string' ? effective.split(/\s/, 1)[0] : '';
  if (document?.origin !== previewOrigin || report?.disposition !== 'report' || !DIRECTIVES.has(directive)) return null;
  return { directive, destination: destination(report.blockedURL ?? report['blocked-uri']) };
}

export default {
  async fetch(request, env) {
    const endpoint = new URL(request.url);
    if (endpoint.pathname !== '/csp-reports' || endpoint.search) return new Response(null, { status: 404 });

    const previewOrigin = env.PREVIEW_ORIGIN;
    const origin = request.headers.get('Origin');
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    const reply = (status) => new Response(null, { status, headers });
    if (!previewOrigin || (origin && origin !== previewOrigin && origin !== 'null')) return reply(403);
    if (origin === previewOrigin) headers['Access-Control-Allow-Origin'] = previewOrigin;

    if (request.method === 'OPTIONS') {
      if (origin !== previewOrigin) return reply(403);
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      return reply(204);
    }
    if (request.method !== 'POST') {
      headers.Allow = 'POST, OPTIONS';
      return reply(405);
    }

    const type = request.headers.get('Content-Type')?.split(';', 1)[0].trim();
    if (type !== 'application/reports+json' && type !== 'application/csp-report') return reply(415);
    let payload;
    try { payload = await readReports(request); } catch { return reply(400); }
    if (payload === undefined) return reply(413);
    // WebKit can send a single Reporting API envelope with the legacy media type.
    const records = Array.isArray(payload) ? payload.slice(0, MAX_REPORTS) : [payload];
    const reports = records.flatMap((entry) => {
      if (entry?.type === 'csp-violation') return [entry.body];
      if (entry?.['csp-report']) return [entry['csp-report']];
      return [];
    });
    if (payload === null || (!Array.isArray(payload) && !reports.length)) return reply(400);
    for (const report of reports) {
      const summary = summarize(report, previewOrigin);
      if (summary) console.log(JSON.stringify({ event: 'csp_preview_report', ...summary }));
    }
    return reply(204);
  },
};
