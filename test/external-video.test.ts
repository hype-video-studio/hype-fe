import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  estimate,
  locked,
  nextVideoOperation,
  ongoing,
  sameCuts,
  validPrompt,
  usableKey,
  usdRate,
  usd,
  videoRequest,
  type VideoJob
} from '~/utils/generation/external-video';
const base = 'http://127.0.0.1:13043';
const id = '80ec9ead-564a-44ad-a75a-267aea67acba';
const endpoint = base + '/api/flows/' + id + '/studio';
const cut = {
  index: 0,
  title: '첫 장면',
  seconds: 2,
  billableSeconds: 3,
  prompt: 'scene',
  upload: true
};
const key = 'offline-test-token';
const step = {
  path: '/jobs/' + id + '/step',
  key,
  csrf: 'token',
  body: { confirmed: true, version: 1 }
};
afterEach(() => vi.unstubAllGlobals());
describe('explicit paid generation', () => {
  it('rounds the whole batch up once and displays fractional Google rates', () => {
    const rate = {
      id: 'OMNI_1080P',
      name: 'Gemini Omni 1.2 Flash · 1080p',
      usdMicrosPerSecond: 104256,
      pricingPage: ''
    } as const;
    expect(usdRate(rate.usdMicrosPerSecond)).toBe('$0.104256');
    expect(usd(estimate([cut], rate))).toBe('$0.313');
    expect(usd(estimate([cut, cut], rate))).toBe('$0.626');
    expect(estimate([{ ...cut, billableSeconds: 15 }], rate)).toBe(1564);
    expect(
      estimate([{ ...cut, billableSeconds: 15 }], {
        ...rate,
        id: 'OMNI_720P',
        usdMicrosPerSecond: 69504
      })
    ).toBe(1043);
    expect(usd(0)).toBe('$0.00');
  });

  it('accepts only the Google key alphabet and exact length limits', () => {
    expect(usableKey('aB0_-'.repeat(3))).toBe(true);
    expect(usableKey('AQ.offline-test-only')).toBe(true);
    expect(usableKey('AQ.offline-test-only\n')).toBe(false);
    expect(usableKey('A'.repeat(12))).toBe(true);
    expect(usableKey('A'.repeat(350))).toBe(true);
    for (const key of [
      'A'.repeat(11),
      'A'.repeat(351),
      'former-key:token',
      'former.key.token',
      ' Googlekey_123',
      'Googlekey_123\n'
    ])
      expect(usableKey(key)).toBe(false);
  });

  it('stops at uncertain, partial or finished jobs and only reads received tickets', () => {
    const job = (
      phase: VideoJob['phase'],
      model: VideoJob['model'] = 'OMNI_1080P'
    ) => ({ phase, model }) as VideoJob;
    expect(nextVideoOperation(job('READY'))).toBe('send');
    expect(nextVideoOperation(job('WAITING'))).toBe('poll');
    expect(nextVideoOperation(job('ASSEMBLE'))).toBe('compose');
    for (const phase of [
      'SUBMITTING',
      'UNKNOWN',
      'POLLING',
      'COMPOSING',
      'PARTIAL',
      'FAILED',
      'CLOSED',
      'COMPLETE'
    ] as const) {
      expect(nextVideoOperation(job(phase))).toBe('stop');
    }
    for (const model of ['STANDARD', 'PRO'] as const) {
      expect(nextVideoOperation(job('READY', model))).toBe('stop');
      expect(nextVideoOperation(job('WAITING', model))).toBe('stop');
      expect(nextVideoOperation(job('ASSEMBLE', model))).toBe('stop');
    }
    expect(ongoing(job('UNKNOWN'))).toBe(true);
    expect(locked(job('SUBMITTING'))).toBe(true);
    expect(ongoing(job('CLOSED'))).toBe(false);
  });
  it('compares all text, cut order and both durations before submitting', () => {
    const second = { ...cut, index: 1 };
    expect(sameCuts([cut], [{ ...cut }])).toBe(true);
    expect(sameCuts([cut, second], [second, cut])).toBe(false);
    expect(sameCuts([cut], [])).toBe(false);
    for (const change of [
      { prompt: 'new' },
      { seconds: 3 },
      { billableSeconds: 2 }
    ])
      expect(sameCuts([cut], [{ ...cut, ...change }])).toBe(false);
    expect(validPrompt('안개가 걷히는 바다\nSoft light.')).toBe(true);
    for (const prompt of ['', ' \t ', 'a\rheader', 'a'.repeat(1501)])
      expect(validPrompt(prompt)).toBe(false);
  });
  it('will only put the key in the step header at a trusted address', async () => {
    vi.stubGlobal('location', { origin: base });
    const signal = new AbortController().signal;
    const send = vi
      .fn<
        (
          url: string,
          init: RequestInit & { headers: Headers }
        ) => Promise<Response>
      >()
      .mockImplementation(async () => Response.json({}));
    vi.stubGlobal('fetch', send);
    for (const target of [
      'https://example.org/api/flows/' + id + '/studio',
      endpoint + '?v=2',
      endpoint + '/..',
      endpoint + '#test'
    ]) {
      await expect(videoRequest(target, signal, step)).rejects.toThrow(
        'Video request failed'
      );
    }
    await expect(
      videoRequest(endpoint, signal, { ...step, path: '/jobs' })
    ).rejects.toThrow('Video request failed');
    await expect(
      videoRequest(endpoint, signal, {
        ...step,
        path: '/jobs/' + id + '/close'
      })
    ).rejects.toThrow('Video request failed');
    await expect(
      videoRequest(endpoint, signal, { ...step, body: { confirmed: false } })
    ).rejects.toThrow('Video request failed');
    expect(send).not.toHaveBeenCalled();
    await videoRequest(endpoint, signal);
    await videoRequest(endpoint, signal, step);
    expect(send.mock.calls[0][1].headers.get('X-Hype-Video-Key')).toBeNull();
    const [address, options] = send.mock.calls[1];
    expect(address).toBe('/api/flows/' + id + '/studio/external' + step.path);
    expect(options).toMatchObject({
      method: 'POST',
      redirect: 'error',
      mode: 'same-origin',
      cache: 'no-store'
    });
    expect(options.headers.get('X-CSRF-TOKEN')).toBe('token');
    expect(options.headers.get('X-Hype-Video-Key')).toBe(key);
    expect(options.body).not.toContain(key);
  });
});
