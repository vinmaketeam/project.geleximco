import { BrunoPairing, pairingPage } from './bruno-pairing.js';
import { tabs, tabData } from './sheet-tabs.js';
import {
  Controller,
  BadRequestException,
  NotFoundException,
  Injectable,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  ServiceUnavailableException,
  ForbiddenException,
  BadGatewayException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';
import { randomBytes } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import { parseCookie } from 'cookie';

const spreadsheet = '1TJQIWH39vsgKqLoJ4_wP6S1957fE4ImopfHmibaAZV0';
const range = "'1. Event Database'!A1:J1024";
const scope = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const nonce = () => randomBytes(32).toString('base64url');
const headers = [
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
];

export function parseEvents(rows: unknown) {
  if (
    !Array.isArray(rows) ||
    !Array.isArray(rows[0]) ||
    !headers.every((h, i) => String(rows[0][i]).trim() === h)
  )
    throw new BadGatewayException('Unexpected event columns');
  return rows.slice(1).flatMap((row: unknown, index) => {
    if (!Array.isArray(row)) return [];
    const cell = (i: number) =>
      typeof row[i] === 'string' ? row[i].trim() : '';
    if (!cell(2)) return [];
    return [
      {
        row: index + 2,
        date: cell(1),
        name: cell(2),
        category: cell(3),
        unit: cell(4),
        venue: cell(5),
        time: cell(6),
        owner: cell(8),
        status: cell(9),
      },
    ];
  });
}

@Injectable()
export class SheetsService {
  readonly origin = process.env.APP_ORIGIN || 'http://localhost:3000';
  readonly secure = this.origin.startsWith('https://');
  readonly pairing = new BrunoPairing();
  private readonly attempts = new LRUCache<
    string,
    { state: string; verifier: string; pairingKey?: string }
  >({ max: 256, ttl: 300000 });
  private readonly sessions = new LRUCache<string, string>({
    max: 512,
    ttl: 1800000,
  });
  constructor() {
    if (
      new URL(this.origin).origin !== this.origin ||
      (!this.secure && this.origin !== 'http://localhost:3000')
    )
      throw new Error('Use HTTPS for APP_ORIGIN outside localhost');
  }
  status(key: string) {
    return {
      configured: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
      ),
      connected: this.sessions.has(key),
    };
  }
  private client() {
    const id = process.env.GOOGLE_CLIENT_ID,
      secret = process.env.GOOGLE_CLIENT_SECRET;
    if (!id || !secret)
      throw new ServiceUnavailableException('Google OAuth is not configured');
    return new OAuth2Client(id, secret, this.origin + '/api/sheets/callback');
  }
  beginPairing(previous: string) {
    if (this.secure) throw new ForbiddenException();
    this.client();
    return this.pairing.begin(previous);
  }
  async start(pairingKey?: string) {
    const client = this.client();
    const { codeChallenge, codeVerifier } =
      await client.generateCodeVerifierAsync();
    const state = nonce(),
      key = nonce();
    this.attempts.set(key, { state, verifier: codeVerifier, pairingKey });
    return {
      key,
      url: client.generateAuthUrl({
        scope: [scope],
        state,
        access_type: 'online',
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        prompt: 'select_account',
      }),
    };
  }
  async exchange(key: string, state: unknown, code: unknown) {
    const attempt = this.attempts.get(key);
    this.attempts.delete(key);
    if (
      !attempt ||
      attempt.state !== state ||
      typeof code !== 'string' ||
      !code
    )
      throw new UnauthorizedException();
    const { tokens } = await this.client().getToken({
      code,
      codeVerifier: attempt.verifier,
    });
    if (!tokens.access_token) throw new UnauthorizedException();
    const session = nonce();
    if (attempt.pairingKey) {
      this.pairing.approve(attempt.pairingKey, session);
      this.sessions.set(session, tokens.access_token);
      return null;
    }
    this.sessions.set(session, tokens.access_token);
    return session;
  }
  forget(key: string) {
    this.sessions.delete(key);
  }
  async summary(key: string) {
    const events = await this.events(key);
    const byStatus = new Map<string, number>();
    for (const event of events) {
      const status = event.status || 'Unspecified';
      byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
    }
    return {
      total: events.length,
      byStatus: Array.from(byStatus, ([status, count]) => ({ status, count })),
    };
  }
  async event(key: string, row: string) {
    if (!/^[1-9]\d{0,3}$/.test(row) || Number(row) < 2 || Number(row) > 1024)
      throw new BadRequestException('Expected a sheet row from 2 to 1024');
    const event = (await this.events(key)).find(
      (item) => item.row === Number(row),
    );
    if (!event) throw new NotFoundException('No event at this row');
    return event;
  }
  async list(key: string, query: Request['query']) {
    if (query.page === undefined && query.pageSize === undefined)
      return this.events(key, query);
    const { page, pageSize } = this.pagination(query);
    const events = await this.events(key, query);
    const start = (page - 1) * pageSize;
    return {
      page,
      pageSize,
      total: events.length,
      totalPages: Math.ceil(events.length / pageSize),
      items: events.slice(start, start + pageSize),
    };
  }
  private pagination(query: Request['query']) {
    const numberParam = (name: string, fallback: number, max: number) => {
      const raw = query[name];
      if (raw === undefined) return fallback;
      if (
        typeof raw !== 'string' ||
        !/^[1-9]\d{0,3}$/.test(raw) ||
        Number(raw) > max
      )
        throw new BadRequestException(
          name + ' must be an integer from 1 to ' + max,
        );
      return Number(raw);
    };
    const page = numberParam('page', 1, 1024);
    const pageSize = numberParam('pageSize', 10, 100);

    return { page, pageSize };
  }
  catalog(key: string) {
    this.requireToken(key);
    return tabs.map(({ slug, title, sheetId, hasHeader }) => ({
      slug,
      title,
      sheetId,
      hasHeader,
    }));
  }
  async tab(key: string, slug: string, query: Request['query']) {
    const token = this.requireToken(key);
    const tab = tabs.find((t) => t.slug === slug);
    if (!tab) throw new NotFoundException('Unknown sheet tab');
    const paging =
      query.page !== undefined || query.pageSize !== undefined
        ? this.pagination(query)
        : null;
    const values = await this.readValues(
      key,
      token,
      "'" + tab.title + "'!A1:" + tab.end,
    );
    const data = tabData(tab, values);
    if (!paging) return data;
    const { page, pageSize } = paging;
    const start = (page - 1) * pageSize;
    return {
      ...data,
      page,
      pageSize,
      totalPages: Math.ceil(data.total / pageSize),
      items: data.items.slice(start, start + pageSize),
    };
  }
  private requireToken(key: string) {
    const token = this.sessions.get(key);
    if (!token) {
      this.client();
      throw new UnauthorizedException();
    }
    return token;
  }
  async events(key: string, query: Request['query'] = {}) {
    const token = this.requireToken(key);
    const filter = (field: string) => {
      const value = query[field] ?? '';
      if (typeof value !== 'string' || value.length > 150)
        throw new BadRequestException(
          'Expected a single filter of at most 150 characters',
        );
      return value.trim().toLowerCase();
    };
    const term = filter('q'),
      status = filter('status'),
      owner = filter('owner');
    const values = await this.readValues(key, token, range);
    return parseEvents(values).filter(
      (event) =>
        (!status || event.status.toLowerCase() === status) &&
        (!owner || event.owner.toLowerCase() === owner) &&
        (!term ||
          [
            event.name,
            event.unit,
            event.category,
            event.venue,
            event.owner,
          ].some((value) => value.toLowerCase().includes(term))),
    );
  }
  private async readValues(key: string, token: string, range: string) {
    try {
      const response = await fetch(
        'https://sheets.googleapis.com/v4/spreadsheets/' +
          spreadsheet +
          '/values/' +
          encodeURIComponent(range) +
          '?valueRenderOption=FORMATTED_VALUE',
        {
          headers: { Authorization: 'Bearer ' + token },
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
          cache: 'no-store',
        },
      );
      if (response.status === 401) {
        this.forget(key);
        throw new UnauthorizedException();
      }
      if (response.status === 403 || response.status === 404)
        throw new ForbiddenException();
      if (!response.ok) throw new BadGatewayException();
      const data = (await response.json()) as { values?: unknown };
      const values = data.values ?? [];
      if (!Array.isArray(values) || !values.every(Array.isArray))
        throw new BadGatewayException();
      return values;
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException
      )
        throw error;
      throw new BadGatewayException('Unable to read sheet data');
    }
  }
}

@Controller('api/sheets')
export class SheetsController {
  constructor(private readonly sheets: SheetsService) {}
  private cookie(name: string) {
    return (this.sheets.secure ? '__Host-' : '') + 'gelex-' + name;
  }
  private read(req: Request, name: string) {
    return parseCookie(req.headers.cookie || '')[this.cookie(name)] || '';
  }
  private options() {
    return {
      path: '/',
      httpOnly: true,
      secure: this.sheets.secure,
      sameSite: 'lax' as const,
    };
  }
  private check(req: Request, res: Response) {
    res.set({
      'Cache-Control': 'no-store, private',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'POST' && req.headers.origin !== this.sheets.origin)
      throw new ForbiddenException();
  }
  private pairingResponse(res: Response, done = false) {
    res.set('Referrer-Policy', 'same-origin');
    res.set(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.google.com",
    );
    res.type('html').send(pairingPage(done));
  }
  @Get('connect')
  pairingForm(@Req() req: Request, @Res() res: Response) {
    this.check(req, res);
    if (this.sheets.secure) throw new ForbiddenException();
    this.pairingResponse(res);
  }
  @Post('complete')
  complete(@Req() req: Request, @Res() res: Response) {
    this.check(req, res);
    const session = this.sheets.pairing.finish(this.read(req, 'pair'));
    if (!session) {
      res
        .status(202)
        .json({
          connected: false,
          message:
            'Complete Google consent in the browser, then resend this request.',
        });
      return;
    }
    this.sheets.forget(this.read(req, 'session'));
    res.clearCookie(this.cookie('pair'), this.options());
    res.cookie(this.cookie('session'), session, {
      ...this.options(),
      maxAge: 1800000,
    });
    res.status(200).json({ connected: true });
  }
  @Post('connect')
  async connect(@Req() req: Request, @Res() res: Response) {
    this.check(req, res);
    if (req.headers['x-sheets-client'] === 'bruno') {
      const { key, code } = this.sheets.beginPairing(this.read(req, 'pair'));
      res.cookie(this.cookie('pair'), key, {
        ...this.options(),
        maxAge: 300000,
      });
      res
        .status(200)
        .json({
          authorizationUrl: this.sheets.origin + '/api/sheets/connect',
          pairingCode: code,
          expiresInSeconds: 300,
          instructions:
            'Open authorizationUrl in your browser, enter pairingCode, approve Google access, then send 03 Finish Google sign-in in Bruno.',
        });
      return;
    }
    const input: unknown = req.body?.pairingCode;
    const pairingKey =
      input === undefined ? undefined : this.sheets.pairing.claim(input);
    const { url, key } = await this.sheets.start(pairingKey);
    res.cookie(this.cookie('attempt'), key, {
      ...this.options(),
      maxAge: 300000,
    });
    res.redirect(303, url);
  }
  @Get('callback')
  async callback(@Req() req: Request, @Res() res: Response) {
    this.check(req, res);
    res.clearCookie(this.cookie('attempt'), this.options());
    try {
      const session = await this.sheets.exchange(
        this.read(req, 'attempt'),
        req.query.state,
        req.query.code,
      );
      if (session === null) {
        this.pairingResponse(res, true);
        return;
      }
      this.sheets.forget(this.read(req, 'session'));
      res.cookie(this.cookie('session'), session, {
        ...this.options(),
        maxAge: 1800000,
      });
      res.redirect(303, this.sheets.origin + '/#sheets');
    } catch {
      res.redirect(303, this.sheets.origin + '/#sheets-error');
    }
  }
  @Get('status')
  status(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.status(this.read(req, 'session'));
  }
  @Get('summary')
  summary(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.summary(this.read(req, 'session'));
  }
  @Get('tabs')
  catalog(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.catalog(this.read(req, 'session'));
  }
  @Get('tabs/:slug')
  tab(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.tab(
      this.read(req, 'session'),
      String(req.params.slug),
      req.query,
    );
  }
  @Get('events/:row')
  event(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.event(this.read(req, 'session'), String(req.params.row));
  }
  @Get('events')
  events(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.check(req, res);
    return this.sheets.list(this.read(req, 'session'), req.query);
  }
  @Post('disconnect')
  disconnect(@Req() req: Request, @Res() res: Response) {
    this.check(req, res);
    this.sheets.forget(this.read(req, 'session'));
    this.sheets.pairing.cancel(this.read(req, 'pair'));
    res.clearCookie(this.cookie('pair'), this.options());
    res.clearCookie(this.cookie('session'), this.options());
    res.status(204).end();
  }
}
