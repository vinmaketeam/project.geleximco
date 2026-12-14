import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { vi } from 'vitest';
import { OAuth2Client } from 'google-auth-library';
import { SheetsController, SheetsService } from '../src/sheets.js';

describe('Sheets integration', () => {
  let app: INestApplication<App>;
  const origin = 'http://localhost:3000';
  beforeEach(async () => {
    vi.stubEnv('APP_ORIGIN', origin);
    vi.stubEnv('GOOGLE_CLIENT_ID', 'fake-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'fake-secret');
    const module = await Test.createTestingModule({
      controllers: [SheetsController],
      providers: [SheetsService],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await app.close();
  });
  it('requires credentials, session and same-origin POST', async () => {
    const api = request(app.getHttpServer());
    await api
      .get('/api/sheets/status')
      .expect(200, { configured: true, connected: false });
    await api.get('/api/sheets/tabs').expect(401);
    await api.get('/api/sheets/tabs/links').expect(401);
    await api.get('/api/sheets/summary').expect(401);
    await api.get('/api/sheets/events/3').expect(401);
    await api.get('/api/sheets/events').expect(401);
    await api
      .post('/api/sheets/connect')
      .set('Origin', 'https://example.com')
      .expect(403);
    await api.post('/api/sheets/disconnect').expect(403);
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    await api.get('/api/sheets/events').expect(503);
  });
  it('rejects an unbound callback', async () => {
    const exchange = vi.spyOn(OAuth2Client.prototype, 'getToken');
    await request(app.getHttpServer())
      .get('/api/sheets/callback?code=fake&state=fake')
      .expect(303)
      .expect('Location', origin + '/#sheets-error');
    expect(exchange).not.toHaveBeenCalled();
  });
  it('binds state and PKCE to browser, projects only requested fields and invalidates sessions', async () => {
    const exchange = vi
      .spyOn(OAuth2Client.prototype, 'getToken')
      .mockImplementation(async () => ({
        tokens: { access_token: 'test-token' },
        res: null,
      }));
    const fetchMock = vi.fn().mockImplementation(() =>
      Response.json({
        values: [
          [
            'Event Month',
            'Event Date',
            'Event Name',
            'Event Category',
            'Business Unit',
            'Venue',
            'Time',
            'Event Information',
            'PIC',
            'Event Status',
          ],
          ['Month'],
          [
            '',
            '',
            'Test event',
            '',
            '',
            '',
            '',
            'secret notes',
            'Owner',
            'Done',
          ],
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = request.agent(app.getHttpServer());
    const start = await api
      .post('/api/sheets/connect')
      .set('Origin', origin)
      .expect(303);
    const params = new URL(start.headers.location).searchParams;
    expect(params.get('scope')).toMatch(/spreadsheets.readonly$/);
    expect(params.get('code_challenge_method')).toBe('S256');
    expect(params.get('redirect_uri')).toBe(origin + '/api/sheets/callback');
    const callback =
      '/api/sheets/callback?code=fake&state=' + params.get('state');
    const login = await api
      .get(callback)
      .expect(303)
      .expect('Location', origin + '/#sheets');
    expect(String(login.headers['set-cookie'])).toMatch(
      /HttpOnly; SameSite=Lax/,
    );
    expect(String(login.headers['set-cookie'])).not.toContain('test-token');
    expect(exchange).toHaveBeenCalledWith(
      expect.objectContaining({ codeVerifier: expect.any(String) }),
    );
    await api
      .get(callback)
      .expect(303)
      .expect('Location', origin + '/#sheets-error');
    const result = await api
      .get('/api/sheets/events?range=other')
      .expect(200)
      .expect('Cache-Control', /no-store/);
    expect(result.body).toHaveLength(1);
    expect(result.body[0].name).toBe('Test event');
    expect(result.text).not.toContain('secret notes');
    expect(fetchMock.mock.calls[0][0]).not.toContain('other');
    await api
      .get('/api/sheets/status')
      .expect(200, { configured: true, connected: true });
    await api
      .get('/api/sheets/summary')
      .expect(200, { total: 1, byStatus: [{ status: 'Done', count: 1 }] });
    await api.get('/api/sheets/events/3').expect(200, result.body[0]);
    await api.get('/api/sheets/events/2').expect(404);
    await api.get('/api/sheets/events?page=1&pageSize=1').expect(200, {
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
      items: result.body,
    });
    await api.get('/api/sheets/events?page=2').expect(200, {
      page: 2,
      pageSize: 10,
      total: 1,
      totalPages: 1,
      items: [],
    });
    await api.get('/api/sheets/events?pageSize=25&status=WIP').expect(200, {
      page: 1,
      pageSize: 25,
      total: 0,
      totalPages: 0,
      items: [],
    });
    await api.get('/api/sheets/events?page=0').expect(400);
    await api.get('/api/sheets/events?pageSize=101').expect(400);
    await api.get('/api/sheets/events?page=1&page=2').expect(400);
    await api.get('/api/sheets/events/1025').expect(400);
    await api
      .get('/api/sheets/events?q=TEST&owner=owner&status=done')
      .expect(200, result.body);
    await api.get('/api/sheets/events?status=WIP').expect(200, []);
    await api.get('/api/sheets/events?q=a&q=b').expect(400);
    const catalog = await api.get('/api/sheets/tabs').expect(200);
    expect(catalog.body).toHaveLength(6);
    await api.get('/api/sheets/tabs/unlisted').expect(404);
    await api.get('/api/sheets/tabs/list?pageSize=101').expect(400);
    fetchMock.mockResolvedValueOnce(
      Response.json({
        values: [['Label', 'URL'], [], ['Doc', 'value'], ['Doc2', 'value2']],
      }),
    );
    const page = await api
      .get('/api/sheets/tabs/links?page=2&pageSize=1&range=Other')
      .expect(200)
      .expect('Cache-Control', /no-store/);
    expect(page.body).toMatchObject({
      total: 2,
      totalPages: 2,
      items: [{ row: 4, values: { Label: 'Doc2', URL: 'value2' } }],
    });
    expect(decodeURIComponent(fetchMock.mock.calls.at(-1)![0])).toContain(
      "'3. Tổng hợp các link'!A1:Z1000",
    );
    fetchMock.mockResolvedValueOnce(
      Response.json({ values: [['only header']] }),
    );
    expect(
      (await api.get('/api/sheets/tabs/social-post').expect(200)).body.items,
    ).toEqual([]);
    fetchMock.mockResolvedValueOnce(
      Response.json({ values: [[null, '2026'], [], ['January']] }),
    );
    expect(
      (await api.get('/api/sheets/tabs/calendar-view').expect(200)).body.items,
    ).toEqual([
      { row: 1, values: { A: null, B: '2026' } },
      { row: 3, values: { A: 'January', B: null } },
    ]);
    await api.post('/api/sheets/disconnect').set('Origin', origin).expect(204);
    await api
      .get('/api/sheets/events')
      .set('Cookie', login.headers['set-cookie'][1].split(';')[0])
      .expect(401);
  });
  it('drops an expired Google token and does not retry it', async () => {
    vi.spyOn(OAuth2Client.prototype, 'getToken').mockImplementation(
      async () => ({ tokens: { access_token: 'expired' }, res: null }),
    );
    const upstream = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', upstream);
    const service = app.get(SheetsService);
    const attempt = await service.start();
    const session = await service.exchange(
      attempt.key,
      new URL(attempt.url).searchParams.get('state'),
      'code',
    );
    await expect(service.events(session!)).rejects.toMatchObject({
      status: 401,
    });
    await expect(service.events(session!)).rejects.toMatchObject({
      status: 401,
    });
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it('pairs a separate Bruno cookie jar once and never signs the browser in as Bruno', async () => {
    const api = app.getHttpServer();
    const bruno = request.agent(api),
      browser = request.agent(api);
    const post = (route: string) =>
      bruno.post('/api/sheets/' + route).set('Origin', origin);
    const start = await post('connect')
      .set('X-Sheets-Client', 'bruno')
      .expect(200);
    const { pairingCode } = start.body;
    expect(start.body.authorizationUrl).toBe(origin + '/api/sheets/connect');
    expect(pairingCode).toMatch(/^[A-F0-9]{12}$/);
    await post('complete').expect(202);
    await browser
      .get('/api/sheets/connect')
      .expect(200)
      .expect(/Authorize Bruno/);
    const claim = () =>
      browser
        .post('/api/sheets/connect')
        .set('Origin', origin)
        .type('form')
        .send({ pairingCode });
    const flow = await claim().expect(303);
    await claim().expect(400);
    const state = new URL(flow.headers.location).searchParams.get('state');
    vi.spyOn(OAuth2Client.prototype, 'getToken').mockImplementation(
      async () => ({ tokens: { access_token: 'secret-token' }, res: null }),
    );
    const result = await browser
      .get('/api/sheets/callback')
      .query({ state, code: 'demo' })
      .expect(200);
    expect(result.text).toContain('Finish Google sign-in');
    expect(result.text).not.toContain('secret-token');
    await browser.get('/api/sheets/events').expect(401);
    await browser
      .post('/api/sheets/complete')
      .set('Origin', origin)
      .expect(401);
    await bruno
      .post('/api/sheets/complete')
      .set('Origin', 'https://example.org')
      .expect(403);
    const session = await post('complete').expect(200, { connected: true });
    expect(String(session.headers['set-cookie'])).toContain('gelex-session=');
    expect(String(session.headers['set-cookie'])).not.toContain('secret-token');
    await request(api)
      .post('/api/sheets/complete')
      .set('Origin', origin)
      .set('Cookie', start.headers['set-cookie'][0].split(';')[0])
      .expect(401);
    await bruno
      .get('/api/sheets/status')
      .expect(200, { configured: true, connected: true });
    await bruno.get('/api/sheets/tabs').expect(200);
    await post('disconnect').expect(204);
    await bruno.get('/api/sheets/tabs').expect(401);
  });
});
