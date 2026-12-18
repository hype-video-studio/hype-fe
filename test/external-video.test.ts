import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  estimate,
  locked,
  nextVideoOperation,
  ongoing,
  sameCuts,
  validPrompt,
  usd,
  videoRequest,
  type VideoJob
} from '~/utils/external-video';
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
  it('keeps three decimal places where a single short clip needs them', () => {
    expect(
      usd(
        estimate([cut], {
          id: 'PRO',
          name: 'Pro',
          usdMillisPerSecond: 112,
          pricingPage: ''
        })
      )
    ).toBe('$0.336');
    expect(usd(84 * 30)).toBe('$2.52');
    expect(usd(112 * 30)).toBe('$3.36');
    expect(usd(0)).toBe('$0.00');
  });
  it('stops at uncertain, partial or finished jobs and only reads received tickets', () => {
    const job = (phase: VideoJob['phase']) => ({ phase }) as VideoJob;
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
