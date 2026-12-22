export type Tier = 'OMNI_1080P' | 'OMNI_720P';
export type JobTier = Tier | 'STANDARD' | 'PRO';
export function isOmniTier(tier: JobTier): tier is Tier {
  return tier === 'OMNI_1080P' || tier === 'OMNI_720P';
}
export type VideoCut = {
  index: number;
  title: string;
  seconds: number;
  billableSeconds: number;
  prompt: string;
  upload: boolean;
};
export type ModelRate = {
  id: Tier;
  name: string;
  pricingPage: string;
  usdMicrosPerSecond: number;
};
export type VideoQuote = {
  scriptRevision: string | null;
  revision: string | null;
  models: ModelRate[];
  cuts: VideoCut[];
  unavailable: 'CHECK_LENGTH' | 'MISSING_PHOTO' | 'STORYBOARD_ONLY' | null;
};
export type VideoJob = {
  id: string;
  projectId?: string | null;
  phase:
    | 'READY'
    | 'SUBMITTING'
    | 'WAITING'
    | 'POLLING'
    | 'ASSEMBLE'
    | 'PARTIAL'
    | 'COMPOSING'
    | 'COMPLETE'
    | 'FAILED'
    | 'UNKNOWN'
    | 'CLOSED';
  version: number;
  finished: number;
  ticket: string | null;
  error: string | null;
  model: JobTier;
  cuts: VideoCut[];
  usdMillis: number;
  approval: string;
};
export type VideoMenu = {
  quote: VideoQuote;
  latest: VideoJob | null;
  csrf: string;
};
export function usd(millis: number) {
  return '$' + (millis / 1000).toFixed(millis % 10 === 0 ? 2 : 3);
}
export function usdRate(micros: number) {
  return '$' + (micros / 1_000_000).toFixed(6);
}
export function videoMillis(seconds: number, micros: number) {
  return Math.ceil((seconds * micros) / 1000);
}
export function estimate(cuts: VideoCut[], rate?: ModelRate) {
  return videoMillis(
    cuts.reduce((sum, cut) => sum + cut.billableSeconds, 0),
    rate?.usdMicrosPerSecond ?? 0
  );
}
// Compare the server snapshot with exactly what was on the approval screen
// before allowing a single paid request.
export function sameCuts(approved: VideoCut[], frozen: VideoCut[]) {
  return (
    approved.length === frozen.length &&
    approved.every((cut, i) => {
      const saved = frozen[i];
      return (
        cut.index === saved.index &&
        cut.seconds === saved.seconds &&
        cut.billableSeconds === saved.billableSeconds &&
        cut.prompt === saved.prompt
      );
    })
  );
}
export function validPrompt(text: string) {
  return (
    text.trim().length > 0 &&
    text.length <= 1500 &&
    Array.from(text).every((letter) => {
      const code = letter.charCodeAt(0);
      return (
        code === 9 || code === 10 || (code >= 32 && (code < 127 || code > 159))
      );
    })
  );
}
export function usableKey(value: string) {
  return (
    value.length >= 12 &&
    value.length <= 350 &&
    !/[^a-zA-Z0-9_-]/.test(value.startsWith('AQ.') ? value.slice(3) : value)
  );
}
export function ongoing(job?: VideoJob | null): job is VideoJob {
  return Boolean(job && !['COMPLETE', 'FAILED', 'CLOSED'].includes(job.phase));
}
export function locked(job: VideoJob) {
  return ['SUBMITTING', 'POLLING', 'COMPOSING'].includes(job.phase);
}
export function nextVideoOperation(job: VideoJob) {
  if (!isOmniTier(job.model)) return 'stop';
  switch (job.phase) {
    case 'READY':
      return 'send';
    case 'WAITING':
      return 'poll';
    case 'ASSEMBLE':
      return 'compose';
    default:
      return 'stop';
  }
}

export class RequestError extends Error {
  constructor(public status: number) {
    super('Video request failed');
  }
}

// Never allow an arbitrary base, redirect or query string to receive a credential.
export function videoEndpoint(endpoint: string) {
  const loc = new URL(endpoint, location.origin);
  if (
    loc.origin !== location.origin ||
    loc.search ||
    loc.hash ||
    loc.username ||
    loc.password ||
    !/^\/api\/flows\/[a-f0-9-]{36}\/studio$/i.test(loc.pathname)
  )
    throw new RequestError(400);
  return loc.pathname + '/external';
}

export async function videoRequest<T>(
  endpoint: string,
  signal: AbortSignal,
  action?: { path: string; csrf: string; body: object; key?: string }
) {
  const headers = new Headers();
  const url = videoEndpoint(endpoint);
  if (action) {
    if (
      !/^\/jobs(?:\/[a-f0-9-]{36}\/(?:step|partial|close))?$/i.test(action.path)
    )
      throw new RequestError(400);
    headers.set('Content-Type', 'application/json');
    headers.set('X-CSRF-TOKEN', action.csrf);
    if (action.key) {
      if (
        !action.path.endsWith('/step') ||
        !usableKey(action.key) ||
        !('confirmed' in action.body) ||
        action.body.confirmed !== true
      )
        throw new RequestError(400);
      headers.set('X-Hype-Video-Key', action.key);
    }
  }
  const res = await fetch(url + (action?.path ?? ''), {
    method: action ? 'POST' : 'GET',
    headers,
    signal,
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    body: action ? JSON.stringify(action.body) : undefined
  });
  if (!res.ok) throw new RequestError(res.status);
  return (await res.json()) as T;
}
