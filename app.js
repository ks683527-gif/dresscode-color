import { REFERENCE_HEX, medianColor } from './color.js';
import { cameraErrorMessage, canSample, createController } from './controller.js';

const AIM_RATIO = 0.2; // styles.css의 .aim과 같은 크기
const AIM_OFFSET = 0.17; // 가운데에서 좌우 칸 중심까지, 영상 짧은 변 기준
const SAMPLE_SIZE = 40;
const HINTS = {
  none: '왼쪽 칸에 흰 종이, 오른쪽 칸에 옷을 가득 대세요.',
  ok: '종이 인식! 그대로 잠깐 고정하세요.',
  bright: '흰 종이가 너무 밝아요. 빛이 덜 강한 곳에서 해 주세요.',
};

const $ = id => document.getElementById(id);
const video = $('video');
const canvas = Object.assign(document.createElement('canvas'), { width: SAMPLE_SIZE, height: SAMPLE_SIZE });
const context = canvas.getContext('2d', { willReadFrequently: true });

let stream = null;
let starting = false;
let cameraError = '';
let state = { busy: false, paper: 'none', progress: null, result: null, message: '' };

const videoTrack = () => stream?.getVideoTracks()[0];

function sampleSquare(offset) {
  const { videoWidth: width, videoHeight: height } = video;
  const short = Math.min(width, height);
  const side = short * AIM_RATIO;
  context.drawImage(video, width / 2 + short * offset - side / 2, (height - side) / 2, side, side, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  return medianColor(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
}

function sampleFrame() {
  if (!canSample({ track: videoTrack(), video, hidden: document.hidden })) return null;
  return { white: sampleSquare(-AIM_OFFSET), cloth: sampleSquare(AIM_OFFSET) };
}

const controller = createController({
  sampleFrame,
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  onState: next => {
    const hadResult = Boolean(state.result);
    state = next;
    if (next.result && !hadResult) video.pause(); // 판정 화면은 정지
    if (!next.result && hadResult) play();
    render();
  },
});

function render() {
  const { busy, paper, progress, result, message } = state;

  $('loading').hidden = progress === null;
  $('progress').value = progress ?? 0;
  $('progress-text').textContent = `${progress ?? 0}%`;

  const panel = $('result');
  panel.hidden = !result;
  if (result) {
    panel.className = result.pass ? 'pass' : 'fail';
    $('score').textContent = `${result.score}%`;
    $('verdict').textContent = result.pass ? '허용 범위!' : '범위 밖';
    $('measured-swatch').style.background = result.hex;
  }

  const idle = progress === null && !result ? HINTS[paper] : '';
  $('paper-aim').classList.toggle('ok', paper === 'ok');
  $('message').textContent = cameraError || message || idle;

  $('measure').textContent = result ? '다시 측정' : '측정';
  $('measure').disabled = busy;
  $('measure').hidden = Boolean(cameraError);
  $('retry').hidden = !cameraError;
}

function play() {
  video.play().catch(() => {});
}

function stopCamera() {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
}

async function startCamera() {
  if (starting) return;
  starting = true;
  stopCamera();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    videoTrack().addEventListener('ended', resume);
    videoTrack().addEventListener('unmute', resume);
    video.srcObject = stream;
    await video.play();
    cameraError = '';
  } catch (error) {
    console.warn(error);
    stopCamera();
    cameraError = cameraErrorMessage(error);
  } finally {
    starting = false;
    render();
  }
}

// iOS는 앱을 벗어나면 카메라를 끊거나 영상을 멈춘다
function resume() {
  if (document.hidden || cameraError) return;
  const track = videoTrack();
  if (track?.readyState !== 'live') return restart();
  if (!state.result) play();
  // 돌아온 뒤에도 음소거가 풀리지 않으면 카메라를 새로 연다
  if (track.muted) setTimeout(() => !document.hidden && track === videoTrack() && track.muted && restart(), 1000);
}

function restart() {
  controller.reset();
  startCamera();
}

$('reference').style.background = $('reference-swatch').style.background = REFERENCE_HEX;
$('measure').addEventListener('click', () => (state.result ? controller.reset() : controller.measure()));
$('retry').addEventListener('click', startCamera);
document.addEventListener('visibilitychange', resume);
window.addEventListener('pageshow', event => event.persisted && resume());
setInterval(() => controller.tick(), 200);

render();
startCamera();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn(error));
