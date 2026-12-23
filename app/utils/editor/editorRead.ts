const transientStatus = new Set([408, 429, 500, 502, 503, 504]);

// Only library and timeline reads use this path. Uploads, saves and renders never retry here.
export async function editorRead(url: string, signal: AbortSignal) {
  const delays = [400, 1200];
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])
      });
      if (
        attempt === delays.length ||
        !transientStatus.has(response.status) ||
        response.headers.has('Retry-After')
      )
        return response;
    } catch (error) {
      if (signal.aborted || attempt === delays.length) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
  }
}
