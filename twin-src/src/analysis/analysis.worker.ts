// 일조·조망 계산 Worker. 화면이 멈추지 않도록 단지 전체 계산(약 1초)을 메인 스레드 밖에서 한다.
import { ALL_UNITS } from '../domain/model';
import { computeRoomSunBatch } from './roomSun';
import { buildObstacles, computeSunBatch, computeViewBatch, prepareSun } from './unitAnalysis';

const obstacles = buildObstacles();
let viewSent = false;

self.onmessage = (e: MessageEvent<{ ymd: string }>) => {
  const { ymd } = e.data;
  if (!viewSent) {
    self.postMessage({ kind: 'view', view: computeViewBatch(ALL_UNITS, obstacles) });
    viewSent = true;
  }
  const sun = prepareSun(ymd, obstacles);
  self.postMessage({
    kind: 'sun',
    sun: computeSunBatch(ALL_UNITS, ymd, obstacles, sun),
    rooms: computeRoomSunBatch(ALL_UNITS, ymd, obstacles, sun),
  });
};
