import { applyGains, deltaE2000, isPass, matchScore, medianOfColors, rgbToHex, rgbToLab, whiteGains } from './color.js';

const FRAME_MS = 60;
const MEASURE_FRAMES = 50; // 약 3초
const CALIBRATE_FRAMES = 10;
const STEADY_TICKS = 5; // 200ms 간격이면 약 1초
const STEADY_DELTA = 5;
const DARK_LIGHTNESS = 15; // 바닥, 뒤집어 놓은 화면

const NOT_READY = '카메라가 아직 준비되지 않았어요. 잠시 후 다시 눌러 주세요.';
const BAD_WHITE = '흰 종이를 사각형에 가득 채우고 밝은 곳에서 다시 해 주세요.';
const CALIBRATED = '보정 완료! 이제 옷을 비춰 주세요.';

const isNearWhite = rgb => Math.max(...rgb) > 100 && Math.min(...rgb) / Math.max(...rgb) > 0.75;

function isSteady(colors) {
  const labs = colors.map(rgbToLab);
  return labs.every((a, i) => labs.slice(i + 1).every(b => deltaE2000(a, b) < STEADY_DELTA));
}

export function createController({ sampleFrame, wait, onState }) {
  let gains = null;
  let recent = [];
  const state = { busy: false, calibrated: false, progress: null, result: null, message: '' };
  const update = changes => {
    Object.assign(state, changes);
    onState({ ...state });
  };

  async function collect(count, onStep) {
    const frames = [];
    for (let i = 1; i <= count; i++) {
      await wait(FRAME_MS);
      const frame = sampleFrame();
      if (frame) frames.push(frame);
      onStep?.(i / count);
    }
    return frames.length * 2 > count ? medianOfColors(frames) : null;
  }

  async function measure() {
    if (state.busy) return;
    recent = [];
    update({ busy: true, progress: 0, result: null, message: '' });
    const color = await collect(MEASURE_FRAMES, ratio => update({ progress: Math.round(ratio * 100) }));
    if (!color) return update({ busy: false, progress: null, message: NOT_READY });
    const corrected = applyGains(color, gains);
    const score = matchScore(corrected);
    update({ busy: false, progress: null, result: { score, pass: isPass(score), hex: rgbToHex(corrected) } });
  }

  async function calibrate() {
    if (state.busy) return;
    recent = [];
    update({ busy: true, result: null, message: '보정 중…' });
    const color = await collect(CALIBRATE_FRAMES);
    const next = color && whiteGains(color);
    if (next) gains = next;
    update({ busy: false, calibrated: gains !== null, message: next ? CALIBRATED : color ? BAD_WHITE : NOT_READY });
  }

  async function tick() {
    if (state.busy || state.result) {
      recent = [];
      return;
    }
    const frame = sampleFrame();
    if (!frame) {
      recent = [];
      return;
    }
    recent = [...recent, frame].slice(-STEADY_TICKS);
    if (recent.length < STEADY_TICKS || !isSteady(recent)) return;
    const corrected = applyGains(frame, gains);
    if (isNearWhite(frame) || isNearWhite(corrected) || rgbToLab(corrected)[0] < DARK_LIGHTNESS) return;
    await measure();
  }

  function reset() {
    if (state.busy) return;
    recent = [];
    update({ result: null, message: '' });
  }

  return { measure, calibrate, tick, reset };
}

// iOS는 백그라운드나 통화 중에 트랙을 끝내지 않고 음소거해 검은 화면만 보내기도 한다
export function canSample({ track, video, hidden }) {
  return !hidden && track?.readyState === 'live' && !track.muted
    && !video.paused && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
}

export function cameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError') return '카메라 권한이 필요해요. 설정 > Safari > 카메라에서 허용한 뒤 다시 열어 주세요.';
  if (error?.name === 'NotFoundError') return '사용할 수 있는 카메라가 없어요.';
  return '카메라를 열 수 없어요. Safari에서 https 주소로 열어 주세요.';
}
