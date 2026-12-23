import { type FrameRange } from '#shared/edit-assistant';
import {
  AUDIO_TRACKS,
  canPlace,
  type AudioClip,
  type AudioMedia
} from '#shared/studio-audio';
import { cues, scenes, wholeFor, type EditContext } from './context';
import { scopeFor } from './scope';
export type ToolLine = FrameRange & { text: string };
export type ToolRequest = {
  lines: ToolLine[];
  voice: string;
  fromTitles: boolean;
};
// Parse only explicit requests. Never forward the conversation, URLs or the
// user's unrelated text when a command can be handled inside the editor.
export function toolRequest(
  message: string,
  ctx: EditContext
): ToolRequest | undefined {
  const quotes: string[] = [];
  const s = message
    .replace(
      /“([^”]+)”|‘([^’]+)’|「([^」]+)」|"([^"]+)"|'([^']+)'/gu,
      (_, ...parts) => {
        quotes.push(parts.slice(0, 5).find(Boolean));
        return '';
      }
    )
    .replace(/\s/g, '');
  if (
    /["“”‘’「」']|하지마|안바|그대로|말고|지마|않아|보내지|지말|취소|그만|필요없|아니라|(?:음성|자막)인식/.test(
      s
    )
  )
    return;
  const narration =
    /(?:나|내)레이션|더빙|음성으로읽|목소리로읽|자막을읽어/.test(s);
  const captions = /자막|번역|캡션/.test(s);
  if (!narration && !captions) return;
  if (
    /뭐야|무엇|어떻게|왜|얼마|방법|가능해|할수있|지원해|있나요|알려|설명|안해|하지않|원하지않|번역된|번역한자막/.test(
      s
    )
  )
    return;
  if (
    !narration &&
    /크기|굵게|색상|글꼴|폰트|스타일|끄기|꺼줘|켜줘|보여줘|제거|삭제|지워|옮겨|위치|설정열/.test(
      s
    )
  )
    return;
  if (!narration && quotes.length) return;
  if (
    /번역|영어|영문|한국어|한글|일본어|일어로|중국어|중문|프랑스어|스페인어|외국어|독일어|아랍어|러시아어|베트남어|태국어|포르투갈어/.test(
      s
    )
  )
    throw Error(
      '자동 번역은 지원하지 않아요. 사용할 문구를 따옴표 안에 직접 입력해 주세요.'
    );
  if (!narration) return;
  if (
    /지워|제거|해제|꺼|켜|삭제|볼륨|음량|줄여|낮춰|빼줘|음소거|높여|키워|올려|작게|크게|페이드|잘안들|%|퍼센트/.test(
      s
    )
  )
    return;
  if (
    !quotes.length &&
    !/생성|만들|추가|넣|붙여|읽|입혀|입히|해줘|해주세요|더빙해|자동|제작/.test(
      s
    )
  )
    return;
  if (
    quotes.length > 1 ||
    /음악|페이드|배속|모자이크|색보정|제거|잘라|삭제|나머지|업로드/.test(s)
  )
    throw Error('음성 제작은 다른 편집과 나눠서 한 번에 하나씩 요청해 주세요.');
  const each = /(?:장면|컷|씬)(?:마다|별)|(?:모든|각)(?:장면|컷|씬)/.test(s);
  const range = each ? wholeFor(ctx) : scopeFor(s, ctx, true);
  const existing = cues(ctx)
    .filter((c) => c.endFrame > range.start && c.startFrame < range.end)
    .map((c) => ({
      start: Math.max(range.start, c.startFrame),
      end: Math.min(range.end, c.endFrame),
      text: c.text
    }));
  const fromTitles =
    !quotes.length && (!existing.length || /장면제목|컷제목/.test(s));
  const lines: ToolLine[] = quotes.length
    ? [{ ...range, text: quotes[0]!.trim() }]
    : fromTitles
      ? []
      : existing;
  if (fromTitles || (each && !quotes.length)) {
    for (const scene of scenes(ctx)) {
      const start = Math.max(range.start, scene.start),
        end = Math.min(range.end, scene.end);
      const text = scene.title.trim();
      if (
        start < end &&
        text &&
        !lines.some((l) => l.start < end && l.end > start)
      )
        lines.push({ start, end, text });
    }
    lines.sort((a, b) => a.start - b.start);
  }
  if (
    !lines.length ||
    lines.some((l) => !l.text || l.text.length > 300) ||
    lines.length > 80
  )
    throw Error(
      '자막이나 장면 제목을 확인해 주세요. 한 문구에 300자, 최대 80개까지 처리할 수 있어요.'
    );
  if (lines.reduce((n, l) => n + l.text.length, 0) > 1600)
    throw Error('문구가 길어요. 장면을 나눠 요청해 주세요.');
  const voice =
    (/남성|남자/.test(s) ? 'M' : 'F') +
    (/차분|낮은/.test(s) ? '2' : /밝은|발랄/.test(s) ? '3' : '1');
  return { lines, voice, fromTitles };
}

export function voicePlacement(
  ctx: EditContext,
  lines: ToolLine[],
  mediaId: string
) {
  if (ctx.media.length >= 12 || ctx.audio.clips.length >= 12)
    throw Error(
      '음원이나 음악 구간이 12개예요. 타임라인에서 여유 공간을 마련해 주세요.'
    );
  const start = lines[0]!.start,
    end = lines.at(-1)!.end;
  const clip: AudioClip = {
    id: '',
    mediaId,
    startFrame: start,
    durationFrames: end - start,
    sourceInFrame: 0,
    volume: 88,
    muted: false
  };
  const track = AUDIO_TRACKS.find((track) =>
    canPlace(
      { ...clip, track },
      ctx.audio.clips,
      end - start,
      ctx.picture.durationFrames
    )
  );
  if (track === undefined)
    throw Error(
      '두 음악 트랙이 모두 사용 중이에요. 빈 구간을 고르거나 한 트랙을 비워 주세요.'
    );
  return { kind: 'SONG' as const, start, end, clip: { ...clip, track } };
}
export type VoicePreview = { url: string; file: File; asset: AudioMedia };
