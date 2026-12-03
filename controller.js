import { correctByPaper, deltaE2000, isPass, matchScore, medianOfColors, paperProblem, rgbToHex, rgbToLab } from './color.js';

const FRAME_MS = 60;
const MEASURE_FRAMES = 50; // 약 3초
const STEADY_TICKS = 5; // 200ms 간격이면 약 1초
const STEADY_DELTA = 5;

const NOT_READY = '카메라가 아직 준비되지 않았어요. 잠시 후 다시 눌러 주세요.';
const NO_PAPER = '왼쪽 칸에 흰 종이를 가득 대 주세요.';
const TOO_BRIGHT = '흰 종이가 너무 밝아요. 빛이 덜 강한 곳에서 해 주세요.';

const isNearWhite = rgb => Math.max(...rgb) > 100 && Math.min(...rgb) / Math.max(...rgb) > 0.75;

function isSteady(colors) {
  const labs = colors.map(rgbToLab);
  return labs.every((a, i) => labs.slice(i + 1).every(b => deltaE2000(a, b) < STEADY_DELTA));
}

// sampleFrame(): { white: 왼쪽 칸 색, cloth: 오른쪽 칸 색 } 또는 null
export function createController({ sampleFrame, wait, onState }) {
  let recent = [];
  const state = { busy: false, paper: 'none', progress: null, result: null, message: '' };
  const update = changes => {
    Object.assign(state, changes);
    onState({ ...state });
  };

  async function measure() {
    if (state.busy) return;
    recent = [];
    update({ busy: true, progress: 0, result: null, message: '' });
    const colors = [];
    const problems = [];
    for (let i = 1; i <= MEASURE_FRAMES; i++) {
      await wait(FRAME_MS);
      const frame = sampleFrame();
      if (frame) {
        const problem = paperProblem(frame.white);
        if (problem) problems.push(problem);
        else colors.push(correctByPaper(frame.cloth, frame.white));
      }
      update({ progress: Math.round((i / MEASURE_FRAMES) * 100) });
    }
    if (colors.length * 2 <= MEASURE_FRAMES) {
      const bright = problems.filter(p => p === 'bright').length;
      const message = !problems.length ? NOT_READY : bright * 2 > problems.length ? TOO_BRIGHT : NO_PAPER;
      return update({ busy: false, progress: null, message });
    }
    const color = medianOfColors(colors);
    const score = matchScore(color);
    update({ busy: false, progress: null, result: { score, pass: isPass(score), hex: rgbToHex(color) } });
  }

  async function tick() {
    if (state.busy || state.result) {
      recent = [];
      return;
    }
    const frame = sampleFrame();
    const paper = frame ? paperProblem(frame.white) ?? 'ok' : 'none';
    if (paper !== state.paper) update({ paper, message: '' });
    if (paper !== 'ok') {
      recent = [];
      return;
    }
    const color = correctByPaper(frame.cloth, frame.white);
    recent = [...recent, color].slice(-STEADY_TICKS);
    // 보정 후 흰색이면 두 칸 모두 종이를 비추는 중
    if (recent.length < STEADY_TICKS || !isSteady(recent) || isNearWhite(color)) return;
    await measure();
  }

  function reset() {
    if (state.busy) return;
    recent = [];
    update({ result: null, message: '' });
  }

  return { measure, tick, reset };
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
