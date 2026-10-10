import type { AddressInfo } from 'node:net';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, startServer } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { createServices } from '../src/practice';

const appFor = (config: Config) => createApp({ config, services: createServices(config) });

describe('http', () => {
  const app = appFor(loadConfig({}));

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('GET /api/nope returns a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body).toHaveProperty('error');
  });
});

describe('loadConfig', () => {
  it('uses loopback defaults', () => {
    const config = loadConfig({});
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(5180);
    expect(path.isAbsolute(config.dataDir)).toBe(true);
    expect(config.dataDir.endsWith('.local-practice')).toBe(true);
  });

  it.each(['0.0.0.0', '192.168.1.5'])('rejects non-loopback host %s', (host) => {
    expect(() => loadConfig({ PRACTICE_HOST: host })).toThrow(
      `Refusing to bind to non-loopback host: ${host}`,
    );
  });

  it('accepts ::1', () => {
    expect(loadConfig({ PRACTICE_HOST: '::1' }).host).toBe('::1');
  });

  it.each(['abc', '70000'])('rejects invalid port %s', (port) => {
    expect(() => loadConfig({ PRACTICE_PORT: port })).toThrow();
  });
});

describe('startServer', () => {
  const app = appFor(loadConfig({}));

  it('binds to 127.0.0.1', async () => {
    const server = await startServer(app, { ...loadConfig({}), host: '127.0.0.1', port: 0, dataDir: '/tmp/unused' });
    try {
      expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('rejects a non-loopback host', async () => {
    await expect(
      startServer(app, { ...loadConfig({}), host: '0.0.0.0', port: 0, dataDir: '/tmp/unused' }),
    ).rejects.toThrow('Refusing to bind to non-loopback host');
  });
});
