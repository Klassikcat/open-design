import { createServer } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { trackClientIdleTime } from '../src/sidecar/server.js';

afterEach(() => { vi.useRealTimers(); });

it('keeps streams and background work alive without counting hidden renderer polls', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  let busy = false;
  const server = createServer((req, res) => {
    res.writeHead(200);
    if (req.url === '/stream') res.write('open');
    else res.end('done');
  });
  const idle = trackClientIdleTime(server, () => busy);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('missing port');
    const url = 'http://127.0.0.1:' + address.port;
    vi.advanceTimersByTime(100);
    await (await fetch(url, { headers: { 'x-od-desktop-proxy': '1' } })).text();
    await (await fetch(url + '/api/observability/event', { method: 'POST' })).text();
    expect(idle()).toBe(100);
    const closed = new Promise<void>(resolve => server.once('request', (_, res) => res.once('close', resolve)));
    const response = await fetch(url + '/stream');
    vi.advanceTimersByTime(500);
    expect(idle()).toBe(0);
    await response.body!.cancel();
    await closed;
    vi.advanceTimersByTime(50);
    expect(idle()).toBe(50);
    busy = true;
    expect(idle()).toBe(0);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
