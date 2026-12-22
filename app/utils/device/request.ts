type DevicePost = { csrf: string; body: object };

// Device requests may carry local files or start work. Keep them on this origin
// and let the caller check job status if a response is lost.
export function deviceRequest(
  url: string,
  signal: AbortSignal,
  post?: DevicePost
) {
  return fetch(url, {
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    ...(post && {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': post.csrf
      },
      body: JSON.stringify(post.body)
    })
  });
}

export async function deviceJson<T>(
  url: string,
  signal: AbortSignal,
  post?: DevicePost
): Promise<T> {
  const response = await deviceRequest(url, signal, post);
  if (!response.ok) throw response.status;
  const data: T = await response.json();
  signal.throwIfAborted();
  return data;
}
