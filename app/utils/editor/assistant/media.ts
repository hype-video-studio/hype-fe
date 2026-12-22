import type { FrameRange } from '#shared/edit-assistant';
import {
  AUDIO_TRACKS,
  EDITOR_FPS as fps,
  TOTAL_FRAMES,
  canPlace,
  type AudioClip
} from '#shared/studio-audio';
import {
  fitVisuals,
  placeVisual,
  type VisualClip,
  type OverlayCorner,
  type OverlaySize
} from '#shared/studio-visual';
import { overlaps, type EditContext } from './context';

// Project media identifiers never form part of the assistant's wire format.
export type MediaEdit = FrameRange &
  (
    | { kind: 'VISUAL'; clip: VisualClip; remove: boolean }
    | { kind: 'SONG'; clip: AudioClip }
  );

export class MediaRequired extends Error {
  constructor(
    public tool: 'visual' | 'audio',
    message: string
  ) {
    super(message);
  }
}

const names = /사진|이미지|동영상|미디어|영상파일|올린영상|업로드한영상/;
const songs = /음악|노래|브금|배경음|음원|bgm/;
const add = /띄워|띄우|추가|넣|배치|겹쳐|얹어|깔아|붙여|덮어|교체|대체/;
const remove = /빼|없애|지워|삭제|제거/;

function corner(s: string): OverlayCorner | undefined {
  const down = /아래|하단|밑/.test(s);
  if (/왼쪽|좌측|좌상|좌하/.test(s))
    return down || s.includes('좌하') ? 'BOTTOM_LEFT' : 'TOP_LEFT';
  if (/오른쪽|우측|우상|우하/.test(s))
    return down || s.includes('우하') ? 'BOTTOM_RIGHT' : 'TOP_RIGHT';
}
function size(s: string): OverlaySize | undefined {
  if (/작게|작은|줄여|줄이/.test(s)) return 'SMALL';
  if (/크게|키워|키우/.test(s)) return 'LARGE';
  if (/보통|중간크기/.test(s)) return 'MEDIUM';
}

function indexFor(s: string) {
  const match = s.match(
    /(?:(\d+)(?:번째|번)|첫(?:번째)?|두번째|세번째)(?=사진|이미지|동영상|미디어|음악|노래|음원|곡)/
  );
  const number = match
    ? match[1]
      ? Number(match[1])
      : match[0].startsWith('첫')
        ? 1
        : match[0].startsWith('두')
          ? 2
          : 3
    : null;
  return { number, rest: match ? s.replace(match[0], '') : s };
}

export function mediaRequest(
  s: string,
  ctx: EditContext,
  scope: (words: string) => FrameRange
): MediaEdit[] | undefined {
  const visual = names.test(s);
  const song = songs.test(s) && add.test(s) && !/다시켜|페이드|음소거/.test(s);
  if (!visual && !song) return;
  if (
    /자막|글자|생성|만들어|검색|찾아|색상|배경제거|회전|잘라|다운로드|파일삭제/.test(
      s
    ) ||
    (visual && songs.test(s))
  )
    return [];
  const { number, rest } = indexFor(s);
  const explicit = /장면|컷|씬|번째|초|전체(?!화면)|내내|그구간|그부분/.test(
    rest
  );
  const { start, end } = explicit
    ? scope(rest.replace(/전체화면/g, ''))
    : { start: ctx.frame, end: ctx.picture.durationFrames ?? TOTAL_FRAMES };
  if (
    start < 0 ||
    end > (ctx.picture.durationFrames ?? TOTAL_FRAMES) ||
    end <= start
  )
    throw Error('영상 안에서 시작과 끝 시간을 확인해 주세요.');
  if (song) {
    if (/교체|대체|다른|작곡|피아노|기타|장르/.test(s)) return [];
    if (number === null && ctx.media.length > 1)
      throw new MediaRequired(
        'audio',
        '음원이 여러 개예요. 음악 목록 순서대로 “2번 음악 넣어 줘”처럼 알려 주세요.'
      );
    const asset = ctx.media[(number ?? 1) - 1];
    if (!asset)
      throw new MediaRequired(
        'audio',
        '음악 탭에서 쓸 곡을 먼저 올려 주세요. 이미 올린 곡은 목록 번호로 골라 주세요.'
      );
    const clip: AudioClip = {
      id: '',
      mediaId: asset.id,
      startFrame: start,
      sourceInFrame: 0,
      durationFrames: Math.min(asset.durationFrames, end - start),
      muted: false,
      volume: Number(s.match(/(\d+)(?:%|퍼센트|프로)/)?.[1] ?? 30)
    };
    const track = AUDIO_TRACKS.find((track) =>
      canPlace(
        { ...clip, track },
        ctx.audio.clips,
        asset.durationFrames,
        ctx.picture.durationFrames
      )
    );
    if (track === undefined || (track === 1 && !/겹쳐|추가|두번째트랙/.test(s)))
      throw Error(
        '여기에 이미 음악이 있어요. 겹쳐 들으려면 “음악을 겹쳐 줘”라고 해 주세요.'
      );
    return [
      {
        kind: 'SONG',
        clip: { ...clip, track },
        start,
        end: start + clip.durationFrames
      }
    ];
  }

  const location = corner(s),
    scale = size(s);
  const type = /사진|이미지/.test(s)
    ? 'PHOTO'
    : /영상/.test(s)
      ? 'VIDEO'
      : null;
  const assets = (ctx.assets ?? []).filter(
    (asset) => !type || asset.kind === type
  );
  const deleting = remove.test(s);
  if (deleting || (!add.test(s) && (location || scale))) {
    const matches = (ctx.picture.visuals ?? []).filter(
      (clip) =>
        (deleting || clip.layer === 'OVERLAY') &&
        assets.some((a) => a.id === clip.assetId) &&
        overlaps(
          {
            start: clip.startFrame,
            end: clip.startFrame + clip.durationFrames
          },
          explicit ? { start, end } : { start, end: start + 1 }
        )
    );
    const clip = matches[0];
    if (!clip || matches.length !== 1 || number !== null)
      throw new MediaRequired(
        'visual',
        '바꿀 미디어가 하나만 나오는 위치에서 요청해 주세요. 원본 파일은 유지돼요.'
      );
    return [
      {
        kind: 'VISUAL',
        start: clip.startFrame,
        end: clip.startFrame + clip.durationFrames,
        remove: deleting,
        clip: deleting
          ? clip
          : {
              ...clip,
              corner: location ?? clip.corner,
              size: scale ?? clip.size
            }
      }
    ];
  }
  if (!add.test(s)) return [];
  if (number === null && assets.length > 1)
    throw new MediaRequired(
      'visual',
      '파일이 여러 개예요. 같은 종류끼리 목록 순서대로 “2번 사진 넣어 줘”처럼 골라 주세요.'
    );
  const asset = assets[(number ?? 1) - 1];
  if (!asset)
    throw new MediaRequired(
      'visual',
      '내 미디어에서 쓸 사진이나 동영상을 먼저 올려 주세요. 이미 올린 파일은 목록 번호로 골라 주세요.'
    );
  const replace = /전체화면|화면가득|가득채|덮어|교체|대체/.test(s);
  const length =
    explicit && !/(?:\d+)초에(?!\d+초)/.test(rest)
      ? end - start
      : Math.min(3 * fps, end - start);
  const clip = placeVisual(
    asset,
    '',
    replace ? 'REPLACEMENT' : 'OVERLAY',
    start,
    length,
    ctx.picture.durationFrames
  );
  if (!replace) {
    clip.corner = location ?? clip.corner;
    clip.size = scale ?? clip.size;
  }
  return [
    {
      kind: 'VISUAL',
      clip,
      start,
      end: start + clip.durationFrames,
      remove: false
    }
  ];
}

const positions = {
  TOP_LEFT: '왼쪽 위',
  TOP_RIGHT: '오른쪽 위',
  BOTTOM_LEFT: '왼쪽 아래',
  BOTTOM_RIGHT: '오른쪽 아래'
};
const sizes = { SMALL: '작게', MEDIUM: '보통', LARGE: '크게' };
const style = (c: VisualClip) =>
  c.layer === 'REPLACEMENT'
    ? '전체 화면'
    : positions[c.corner ?? 'TOP_RIGHT'] + ' · ' + sizes[c.size ?? 'MEDIUM'];

export function editMedia(
  ctx: EditContext,
  action: MediaEdit,
  id: () => string
) {
  const { audio, picture } = ctx;
  if (action.kind === 'SONG') {
    const clip = { ...action.clip, id: id() };
    const asset = ctx.media.find((m) => m.id === clip.mediaId);
    if (
      !asset ||
      audio.clips.length >= 12 ||
      !Number.isInteger(clip.volume) ||
      clip.volume < 0 ||
      clip.volume > 100 ||
      !canPlace(
        clip,
        audio.clips,
        asset.durationFrames,
        ctx.picture.durationFrames
      )
    )
      throw Error('음악 탭에서 음원 길이와 크기, 빈 트랙을 확인해 주세요.');
    return {
      picture,
      audio: {
        ...audio,
        clips: [...audio.clips, clip].sort(
          (a, b) => a.startFrame - b.startFrame
        )
      },
      step: {
        action,
        title: asset.name.startsWith('내레이션 · ')
          ? '내레이션 추가'
          : '음악 추가',
        before: '없음',
        after: asset.name + ' · ' + clip.volume + '%',
        frame: clip.startFrame
      }
    };
  }
  const clips = picture.visuals ?? [];
  const clip = { ...action.clip, id: action.clip.id || id() };
  const asset = ctx.assets?.find((m) => m.id === clip.assetId);
  const old = clips.find((m) => m.id === clip.id);
  if (!asset || (action.clip.id && !old))
    throw Error('내 미디어에서 바꿀 파일을 다시 확인해 주세요.');
  const visuals = action.remove
    ? clips.filter((c) => c.id !== clip.id)
    : fitVisuals(clips, clip, asset, picture.durationFrames);
  if (!visuals)
    throw Error(
      '같은 줄에 미디어가 겹치거나 길이가 맞지 않아요. 빈 구간을 골라 주세요.'
    );
  return {
    audio,
    picture: { ...picture, visuals },
    step: {
      action,
      title: asset.name,
      before: old ? style(old) : '없음',
      after: action.remove ? '타임라인에서 빼기' : style(clip),
      frame: clip.startFrame
    }
  };
}
