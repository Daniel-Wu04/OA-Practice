import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

describe('serving the built web app (webDir)', () => {
  const INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';
  let webDir: string;

  beforeAll(() => {
    webDir = mkdtempSync(path.join(os.tmpdir(), 'lp-webdir-'));
    writeFileSync(path.join(webDir, 'index.html'), INDEX_HTML);
    mkdirSync(path.join(webDir, 'assets'));
    writeFileSync(path.join(webDir, 'assets', 'a.js'), 'console.log("a");\n');
  });

  afterAll(() => {
    rmSync(webDir, { recursive: true, force: true });
  });

  const withWebDir = () => appFor({ ...loadConfig({}), dataDir: webDir, webDir });

  it('GET / serves index.html with Cache-Control: no-cache', async () => {
    const res = await request(withWebDir()).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.text).toBe(INDEX_HTML);
  });

  it('GET /assets/a.js serves the asset', async () => {
    const res = await request(withWebDir()).get('/assets/a.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toBe('console.log("a");\n');
    expect(res.headers['cache-control']).not.toBe('no-cache');
  });

  it('GET /api/nope is still a JSON 404', async () => {
    const res = await request(withWebDir()).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  it('GET /api/health is still ok', async () => {
    const res = await request(withWebDir()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('without webDir, GET / stays a 404', async () => {
    const res = await request(appFor(loadConfig({}))).get('/');
    expect(res.status).toBe(404);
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
