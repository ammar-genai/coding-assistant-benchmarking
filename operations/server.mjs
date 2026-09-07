import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openStore, OperationError } from './store.mjs';

export function createOperationsServer(path) {
  const store = openStore(path);
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Vary', 'Origin');
    const send = (status, data) => { response.writeHead(status); response.end(JSON.stringify(data)); };
    const host = request.headers.host ?? '';
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return send(403, { error: 'Local host required.' });
    const origin = request.headers.origin;
    if (origin) {
      if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(403, { error: 'Only local browser origins are allowed.' });
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (request.method === 'OPTIONS') return send(204, null);
    try {
      if (request.method === 'GET' && request.url === '/state') return send(200, store.state());
      if (request.method !== 'POST') return send(404, { error: 'Not found.' });
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: 'JSON is required.' });
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > 16_384) throw new OperationError('Request too large.', 413);
      }
      let input;
      try { input = JSON.parse(body); } catch { throw new OperationError('Invalid JSON.'); }
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new OperationError('Expected an object.');
      switch (request.url) {
        case '/command': return send(200, store.command(input));
        case '/deliver': return send(200, store.deliver(input.messageId, input.mode));
        case '/recover': return send(200, store.recover());
        default: return send(404, { error: 'Not found.' });
      }
    } catch (error) {
      if (!(error instanceof OperationError)) console.error(error);
      send(error instanceof OperationError ? error.status : 500, { error: error instanceof OperationError ? error.message : 'Unexpected service error.' });
    }
  });
  server.on('close', () => store.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const path = resolve(process.env.OPERATIONS_DB ?? '.tmp/operations/operations.sqlite');
  mkdirSync(dirname(path), { recursive: true });
  const port = Number(process.env.OPERATIONS_PORT ?? 4318);
  const server = createOperationsServer(path);
  server.listen(port, '127.0.0.1', () => console.log(`Operations service: http://127.0.0.1:${server.address().port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
}
