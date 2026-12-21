import { durationConflict, topicIssue } from '#shared/prompt';
import type { H3Event } from 'h3';

type FlowResult = { id: string } | { error: string; suggestion?: string };

export async function createFlow(
  event: H3Event,
  value: unknown
): Promise<FlowResult> {
  const {
    public: { apiBaseUrl: apiUrl }
  } = useRuntimeConfig(event);
  const prompt = typeof value === 'string' ? value.trim() : '';
  if (!prompt) return { error: '영상 주제를 입력해 주세요.' };

  if (prompt.length > 2000)
    return { error: '주제는 2,000자까지 입력할 수 있어요.' };
  if (durationConflict(prompt))
    return { error: '현재 영상 길이는 30초예요. 길이를 확인해 주세요.' };
  const cookie = sessionHeader(event);
  const loginError = {
    error: '로그인 후 주제를 저장할 수 있습니다.'
  };
  if (!cookie) return loginError;

  let id: string;
  try {
    const response = await fetch(`${apiUrl}/api/flows`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    if (response.status === 401) return loginError;
    const notice = await topicIssue(response);
    if (notice) return notice;
    if (!response.ok) throw new Error();

    const result = await response.json();
    if (typeof result?.id !== 'string' || !result.id) throw new Error();
    id = result.id;
  } catch {
    return { error: '주제를 저장하지 못했습니다. 다시 시도해 주세요.' };
  }

  return { id };
}
