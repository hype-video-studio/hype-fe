'use client';

import { useEffect, useRef, useState } from 'react';
import { Cell, Grid, Gridline } from 'react-resizable-panels';
import {
  Film,
  FolderOpen,
  ListVideo,
  Maximize,
  Monitor,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkle,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react';

const name = 'osaka_30s_wind';
const duration = 30;
const fps = 24;
const mediaFiles = [
  { file: name + '.mp4', duration: '00:30', poster: '/edit/poster.jpg' },
  { file: 'osaka_excerpt.mp4', duration: '00:06', poster: '/edit/excerpt.jpg' },
  { file: 'piano_loop.m4a', duration: '00:08', poster: null }
];
const heading =
  'flex h-11 shrink-0 items-center gap-2 px-4 text-xs font-semibold';
const tool =
  'inline-grid size-8 cursor-pointer place-items-center rounded-md text-(--edit-secondary) hover:text-[CanvasText] aria-pressed:text-(--edit-accent) focus-visible:outline-(--edit-accent)';

const desktopColumns = [
  { defaultSize: '19%', minSize: 110 },
  { defaultSize: '34%', minSize: 90 },
  { defaultSize: '47%', minSize: 280 }
];
const mobileColumns = [
  { defaultSize: '40%', minSize: 100 },
  { defaultSize: '60%', minSize: 90 }
];
const desktopRows = [
  { defaultSize: '70%', minSize: 260 },
  { defaultSize: '30%', minSize: 170 }
];
const mobileRows = [
  { defaultSize: 160, minSize: 100 },
  { minSize: 260 },
  { defaultSize: '30%', minSize: 170 }
];
const handle =
  'relative grid place-items-center hover:before:bg-(--edit-accent) focus-visible:before:bg-(--edit-accent) active:before:bg-(--edit-accent)';
const columnHandle = handle + ' w-2 before:h-full before:w-px';
const rowHandle = handle + ' h-2 before:h-px before:w-full';

function timecode(seconds: number) {
  const frames = Math.floor(seconds * fps);
  return (
    '00:00:' +
    String(Math.floor(frames / fps)).padStart(2, '0') +
    ':' +
    String(frames % fps).padStart(2, '0')
  );
}

export default function SampleEditor() {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(100);
  const lastAudibleVolume = useRef(100);

  const [desktop, setDesktop] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  function changeVolume(percent: number) {
    if (!video.current) return;
    setVolume(percent);
    video.current.volume = percent / 100;
    video.current.muted = percent === 0;
    if (percent > 0) lastAudibleVolume.current = percent;
  }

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
      data-edit-workspace
      aria-label="영상 편집기"
      className="relative flex min-h-[680px] md:min-h-[560px] flex-1 flex-col overflow-hidden text-[CanvasText] [--edit-panel:#2c2c2e] contrast-more:[--edit-panel:#3a3a3c] [--edit-accent:#0a84ff] supports-[color:AccentColor]:[--edit-accent:AccentColor] [--edit-secondary:color-mix(in_srgb,CanvasText_68%,transparent)] [--edit-separator:color-mix(in_srgb,CanvasText_18%,transparent)] contrast-more:[--edit-secondary:CanvasText] contrast-more:[--edit-separator:GrayText]"
    >
      <Grid
        className="absolute inset-0"
        columns={desktop ? desktopColumns : mobileColumns}
        rows={desktop ? desktopRows : mobileRows}
      >
        <Cell
          column={0}
          row={0}
          className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)"
        >
          <h2 className={heading}>
            <FolderOpen size={15} />
            미디어
          </h2>
          <ul
            aria-label="미디어 파일"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3"
          >
            {mediaFiles.map(({ file, duration, poster }, index) => (
              <li key={file}>
                <div
                  className={`relative grid aspect-video place-items-center overflow-hidden rounded-md border bg-contain bg-center bg-no-repeat ${index === 0 ? 'border-(--edit-accent)' : 'border-(--edit-separator)'}`}
                  style={
                    poster ? { backgroundImage: `url(${poster})` } : undefined
                  }
                >
                  {!poster && <Music2 size={24} />}
                  <span className="absolute right-1 bottom-1 px-1 text-[10px] text-white text-shadow-md text-shadow-black">
                    {duration}
                  </span>
                </div>
                <p className="mt-2 flex items-center gap-2 text-xs">
                  {poster ? (
                    <Film size={13} className="shrink-0" />
                  ) : (
                    <Music2 size={13} className="shrink-0" />
                  )}
                  <span className="truncate" title={file}>
                    {file}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </Cell>
        <Gridline
          type="column"
          column={1}
          rowSpan={1}
          className={columnHandle}
          elementRef={(node) => node?.setAttribute('aria-label', '미디어 너비')}
        />
        <Cell
          column={1}
          row={0}
          className="min-h-0 overflow-auto rounded-xl bg-(--edit-panel)"
        >
          <h2 className={heading}>
            <Sparkle size={15} />
            AI
          </h2>
        </Cell>
        {desktop ? (
          <Gridline
            type="column"
            column={2}
            rowSpan={1}
            className={columnHandle}
            elementRef={(node) => node?.setAttribute('aria-label', '뷰어 너비')}
          />
        ) : (
          <Gridline
            type="row"
            row={1}
            className={rowHandle}
            elementRef={(node) => node?.setAttribute('aria-label', '뷰어 높이')}
          />
        )}
        <Cell
          column={desktop ? 2 : 0}
          row={desktop ? 0 : 1}
          columnSpan={desktop ? 1 : 2}
          className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)"
        >
          <h2 className={heading}>
            <Monitor size={15} />
            뷰어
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
              onVolumeChange={({ currentTarget }) =>
                setVolume(
                  currentTarget.muted
                    ? 0
                    : Math.round(currentTarget.volume * 100)
                )
              }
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
            <div className="group relative ml-auto flex items-center">
              <button
                className={tool}
                aria-label="음소거"
                aria-pressed={volume === 0}
                onClick={() =>
                  changeVolume(volume ? 0 : lastAudibleVolume.current)
                }
              >
                {volume === 0 ? (
                  <VolumeX size={16} />
                ) : volume < 50 ? (
                  <Volume1 size={16} />
                ) : (
                  <Volume2 size={16} />
                )}
              </button>
              <div className="invisible absolute right-0 bottom-full z-20 pb-1 group-hover:visible group-focus-within:visible lg:inset-y-0 lg:right-full lg:pb-0">
                <div className="flex h-8 items-center rounded-full bg-surface-outer/95 px-3 shadow-sm">
                  <input
                    aria-label="음량"
                    aria-valuetext={volume + '%'}
                    type="range"
                    min={0}
                    max={100}
                    value={volume}
                    onChange={(event) =>
                      changeVolume(event.currentTarget.valueAsNumber)
                    }
                    className="h-7 w-20 cursor-pointer accent-current focus-visible:outline-(--edit-accent)"
                  />
                </div>
              </div>
            </div>
            <button
              className={tool}
              aria-label="전체 화면"
              onClick={() =>
                void video.current?.requestFullscreen?.().catch(() => {})
              }
            >
              <Maximize size={14} />
            </button>
          </div>
        </Cell>
        <Gridline
          type="row"
          row={desktop ? 1 : 2}
          className={rowHandle}
          elementRef={(node) =>
            node?.setAttribute('aria-label', '타임라인 높이')
          }
        />
        <Cell
          column={0}
          columnSpan={desktop ? 3 : 2}
          row={desktop ? 1 : 2}
          className=" overflow-hidden rounded-xl bg-(--edit-panel)"
        >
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
        </Cell>
      </Grid>
    </section>
  );
}
