export const ZOOM_LEVELS = [1, 2];
export const DEFAULT_ZOOM = 2;
export const ZOOM_KEY = 'dresscode-zoom';

export function loadZoom(storage) {
  try {
    const value = Number(storage?.getItem(ZOOM_KEY));
    return ZOOM_LEVELS.includes(value) ? value : DEFAULT_ZOOM;
  } catch {
    return DEFAULT_ZOOM;
  }
}

export function saveZoom(storage, zoom) {
  try {
    storage?.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // 저장하지 못해도 이번 실행에서는 그대로 쓴다
  }
}

const supported = (zoom, caps) => Boolean(caps?.zoom) && zoom >= caps.zoom.min && zoom <= caps.zoom.max;

// 2배를 지원할 때만 전환 버튼을 보여준다
export const zoomOptions = caps => (ZOOM_LEVELS.every(z => supported(z, caps)) ? [...ZOOM_LEVELS] : []);

// 카메라에 적용할 배율. 줌을 쓸 수 없으면 null(기본 1배 그대로)
export const applicableZoom = (zoom, caps) => (zoomOptions(caps).length && supported(zoom, caps) ? zoom : null);
