// 일조·조망 계산 Worker. 화면이 멈추지 않도록 단지 전체 계산을 메인 스레드 밖에서 한다.
// 순서: 요청한 날짜의 일조를 먼저 보내고, 조망(날짜와 무관, 한 번만)은 그 뒤에 계산한다.
// 날짜를 빠르게 여러 번 바꾸면 밀린 요청 중 마지막 날짜만 계산한다. 결과 배열은 복사 없이 넘긴다(Transferable).
import { ALL_UNITS } from '../domain/model';
import { computeRoomSunBatch } from './roomSun';
import { buildObstacles, computeSunBatch, computeViewBatch, prepareSun } from './unitAnalysis';

const obstacles = buildObstacles();
let viewSent = false;
let pending: string | null = null;
let scheduled = false;

const buffers = (o: object): ArrayBuffer[] =>
  Object.values(o)
    .filter((v): v is ArrayBufferView => ArrayBuffer.isView(v))
    .map((v) => v.buffer as ArrayBuffer);

function run() {
  scheduled = false;
  const ymd = pending;
  pending = null;
  if (ymd) {
    const sunSetup = prepareSun(ymd, obstacles);
    const sun = computeSunBatch(ALL_UNITS, ymd, obstacles, sunSetup);
    const rooms = computeRoomSunBatch(ALL_UNITS, ymd, obstacles, sunSetup);
    self.postMessage({ kind: 'sun', sun, rooms }, { transfer: [...buffers(sun), ...buffers(rooms)] });
  }
  if (!viewSent) {
    // 조망 계산 전에 새 날짜 요청이 와 있으면 그것부터
    if (pending) return schedule();
    const view = computeViewBatch(ALL_UNITS, obstacles);
    self.postMessage({ kind: 'view', view }, { transfer: buffers(view) });
    viewSent = true;
  }
  if (pending) schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(run, 0); // 이미 도착해 있는 메시지를 먼저 받아 마지막 날짜만 남긴다
}

self.onmessage = (e: MessageEvent<{ ymd: string }>) => {
  pending = e.data.ymd;
  schedule();
};
