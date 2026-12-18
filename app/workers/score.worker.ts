import { compose } from '../utils/device/score';
import { sampleRate, type ScoreConfig } from '../utils/device/presets';
import { waveFile } from '../utils/device/audio';

self.onmessage = ({ data }: MessageEvent<ScoreConfig>) => {
  self.postMessage(waveFile(compose(data), sampleRate, 2));
};
