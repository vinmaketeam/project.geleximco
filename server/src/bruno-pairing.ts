import { randomBytes } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

type Pair = { code: string; started: boolean; session?: string };
export class BrunoPairing {
  private pairs = new LRUCache<string, Pair>({ max: 128, ttl: 300000 });
  begin(previous: string) {
    this.cancel(previous);
    const key = randomBytes(32).toString('base64url');
    const code = randomBytes(6).toString('hex').toUpperCase();
    this.pairs.set(key, { code, started: false });
    return { key, code };
  }
  claim(input: unknown) {
    if (typeof input === 'string') {
      const code = input.trim().toUpperCase();
      for (const [key, pair] of this.pairs.entries()) {
        if (!pair.started && pair.code === code) {
          pair.started = true;
          return key;
        }
      }
    }
    throw new BadRequestException(
      'Invalid or expired code. Start a new sign-in in Bruno.',
    );
  }
  approve(key: string, session: string) {
    const pair = this.pairs.get(key);
    if (!pair?.started || pair.session) throw new UnauthorizedException();
    pair.session = session;
  }
  finish(key: string) {
    const pair = this.pairs.get(key);
    if (!pair)
      throw new UnauthorizedException(
        'Start sign-in in Bruno with cookies enabled.',
      );
    if (!pair.session) return null;
    this.pairs.delete(key);
    return pair.session;
  }
  cancel(key: string) {
    this.pairs.delete(key);
  }
}

export function pairingPage(done = false) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Geleximco · Bruno</title>
 <style>body{font:16px/1.55 system-ui;background:#f6f7fa;color:#192334}main{max-width:430px;margin:10vh auto;padding:32px;border:1px solid #e5e8ef;background:white;border-radius:18px}b{color:#d92232}h1{font-size:24px}input,button{display:block;width:100%;box-sizing:border-box;padding:12px;border-radius:9px;font:inherit;margin:10px 0;border:1px solid #cfd4dd}input{letter-spacing:2px;text-transform:uppercase}button{background:#d92232;color:white;cursor:pointer;border:none}</style>
 <main><b>GELEXIMCO</b>${
   done
     ? '<h1>Google sign-in complete</h1><p>Return to Bruno and send <strong>03 Finish Google sign-in</strong> before the pairing expires. You can close this tab.</p>'
     : '<h1>Authorize Bruno</h1><p>Only enter a code you requested in your own local Bruno collection. This gives that client read access to the Geleximco workbook for up to 30 minutes.</p><form method="post" action="/api/sheets/connect"><label>Pairing code<input name="pairingCode" autocomplete="off" required maxlength="12" pattern="[a-fA-F0-9]{12}" autofocus></label><button>Continue with Google</button></form>'
 }</main></html>`;
}
