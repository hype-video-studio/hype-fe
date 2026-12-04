'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Film,
  FolderOpen,
  ListVideo,
  Maximize,
  Monitor,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX
} from 'lucide-react';

const name = 'osaka_30s_wind';
const duration = 30;
const fps = 24;
const heading =
  'flex h-11 shrink-0 items-center gap-2 border-b border-(--edit-separator) px-4 text-xs font-semibold';
const tool =
  'inline-grid size-8 cursor-pointer place-items-center rounded-md text-(--edit-secondary) hover:text-[CanvasText] aria-pressed:text-(--edit-accent) focus-visible:outline-(--edit-accent)';

function timecode(seconds: number) {
  const frames = Math.floor(seconds * fps);
  return (
    '00:00:' +
    String(Math.floor(frames / fps)).padStart(2, '0') +
    ':' +
    String(frames % fps).padStart(2, '0')
  );
}

export default function EditPage() {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [library, setLibrary] = useState(true);
  const [inspector, setInspector] = useState(true);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    function updatePanels() {
      setLibrary(desktop.matches);
      setInspector(desktop.matches);
    }
    updatePanels();
    desktop.addEventListener('change', updatePanels);
    return () => desktop.removeEventListener('change', updatePanels);
  }, []);

  function seek(seconds: number) {
    if (video.current)
      video.current.currentTime = Math.min(duration, Math.max(0, seconds));
  }

  function togglePlayback() {
    const player = video.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => setPlaying(false));
    else player.pause();
  }

  return (
    <section
      aria-label="영상 편집기"
      className="flex min-h-[560px] flex-1 flex-col overflow-hidden text-[CanvasText] [--edit-accent:#0a84ff] supports-[color:AccentColor]:[--edit-accent:AccentColor] [--edit-secondary:color-mix(in_srgb,CanvasText_68%,transparent)] [--edit-separator:color-mix(in_srgb,CanvasText_18%,transparent)] contrast-more:[--edit-secondary:CanvasText] contrast-more:[--edit-separator:GrayText]"
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-(--edit-separator) px-4">
        <Clapperboard size={19} />
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">
          {name}
        </h1>
        <button
          className={tool}
          aria-label="미디어 브라우저"
          aria-pressed={library}
          onClick={() => setLibrary(!library)}
        >
          <PanelLeft size={17} />
        </button>
        <button
          className={tool}
          aria-label="인스펙터"
          aria-pressed={inspector}
          onClick={() => setInspector(!inspector)}
        >
          <PanelRight size={17} />
        </button>
      </div>

      <div className="relative flex min-h-72 flex-1">
        {library && (
          <aside className="absolute inset-y-0 left-0 z-10 w-36 overflow-auto border-r border-(--edit-separator) md:static md:w-[19%]">
            <h2 className={heading}>
              <FolderOpen size={15} />
              미디어
            </h2>
            <div className="p-3">
              <div className="relative aspect-video overflow-hidden rounded-md border border-(--edit-accent) bg-[url('/edit/poster.jpg')] bg-contain bg-center bg-no-repeat">
                <span className="absolute right-1 bottom-1 rounded text-white text-shadow-md text-shadow-black px-1 text-[10px]">
                  00:30
                </span>
              </div>
              <p className="mt-2 flex items-center gap-2 truncate text-xs">
                <Film size={13} />
                {name}
              </p>
            </div>
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className={heading}>
            <Monitor size={15} />
            뷰어
            <span className="ml-auto font-normal text-(--edit-secondary)">
              9:16
            </span>
          </h2>
          <div className="relative min-h-40 flex-1">
            {/* The editor previews the source clip, which has no caption track. */}
            {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
            <video
              ref={video}
              src="/edit/osaka_30s_wind.mp4"
              poster="/edit/poster.jpg"
              playsInline
              preload="auto"
              muted={muted}
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              onSeeked={(e) => setTime(e.currentTarget.currentTime)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              className="absolute inset-0 size-full object-contain"
            />
          </div>
          <div className="flex h-11 items-center justify-center gap-1 px-2">
            <span className="mr-auto text-xs tabular-nums">
              {timecode(time)}
            </span>
            <button
              className={tool}
              aria-label="이전 프레임"
              onClick={() =>
                seek((video.current?.currentTime ?? time) - 1 / fps)
              }
            >
              <SkipBack size={14} />
            </button>
            <button
              className={tool}
              aria-label={playing ? '일시 정지' : '재생'}
              onClick={togglePlayback}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              className={tool}
              aria-label="다음 프레임"
              onClick={() =>
                seek((video.current?.currentTime ?? time) + 1 / fps)
              }
            >
              <SkipForward size={14} />
            </button>
            <button
              className={tool + ' ml-auto'}
              aria-label="전체 화면"
              onClick={() =>
                void video.current?.requestFullscreen?.().catch(() => {})
              }
            >
              <Maximize size={14} />
            </button>
          </div>
        </div>
        {inspector && (
          <aside className="absolute inset-y-0 right-0 z-10 w-36 overflow-auto border-l border-(--edit-separator) md:static md:w-[21%]">
            <h2 className={heading}>
              <SlidersHorizontal size={15} />
              인스펙터
            </h2>
            <div className="space-y-4 p-4 text-xs">
              <h3 className="flex items-center gap-2 font-semibold">
                <Film size={14} />
                비디오
              </h3>
              <dl className="space-y-3">
                {[
                  ['해상도', '1080 × 1920'],
                  ['프레임률', '24 fps'],
                  ['코덱', 'H.264'],
                  ['길이', '00:00:30:00']
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex flex-wrap justify-between gap-1"
                  >
                    <dt className="text-(--edit-secondary)">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex items-center justify-between border-t border-(--edit-separator) pt-3">
                <span>오디오</span>
                <button
                  className={tool}
                  aria-label="음소거"
                  aria-pressed={muted}
                  onClick={() => setMuted(!muted)}
                >
                  {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      <section className="min-h-44 basis-[30%] border-t border-(--edit-separator)">
        <h2 className={heading}>
          <ListVideo size={16} />
          타임라인
          <span className="ml-auto font-normal text-(--edit-secondary)">
            00:00:30:00
          </span>
        </h2>
        <div className="relative mx-4 mt-3">
          <div className="flex justify-between border-b border-(--edit-separator) pb-2 text-[10px] text-(--edit-secondary)">
            {[0, 5, 10, 15, 20, 25, 30].map((s) => (
              <span key={s}>00:{String(s).padStart(2, '0')}</span>
            ))}
          </div>
          <div className="mt-4 overflow-hidden rounded-md border border-(--edit-accent)">
            <div className="flex h-12 items-end bg-[url('/edit/filmstrip.jpg')] bg-size-[100%_100%]">
              <span className="rounded-tr text-white text-shadow-md text-shadow-black px-2 py-0.5 text-[10px]">
                {name}
              </span>
            </div>
            <div className="h-6 grayscale bg-[url('/edit/wave.png')] bg-size-[100%_100%]" />
          </div>
          <div
            className="pointer-events-none absolute inset-y-0 w-px bg-current"
            style={{ left: (time / duration) * 100 + '%' }}
          >
            <div className="size-2 -translate-x-1/2 rotate-45 bg-current" />
          </div>
          <input
            aria-label="타임라인 재생 위치"
            type="range"
            min={0}
            max={duration}
            step={1 / fps}
            value={time}
            onChange={(e) => seek(e.currentTarget.valueAsNumber)}
            className="absolute inset-0 size-full cursor-crosshair opacity-0"
          />
        </div>
      </section>
    </section>
  );
}
