import { timecode } from '#shared/studio';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { frameAtTime } from '#shared/studio-timeline';
export function frameTimecode(seconds: number) {
  const frames = frameAtTime(seconds);
  return (
    '00:' +
    timecode(Math.floor(frames / fps)) +
    ':' +
    String(frames % fps).padStart(2, '0')
  );
}
