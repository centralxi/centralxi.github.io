// 주변 환경 (OSM): 하천·수면·녹지·공원·도로. scripts/build-env.mjs가 만든 src/data/env.json을 풀어 쓴다.
import env from '../data/env.json';
import { decodeRing, type XZ } from './model';

export type AreaKind = 'water' | 'green' | 'wood' | 'pitch' | 'playground';
export interface EnvArea {
  kind: AreaKind;
  ring: XZ[];
  name: string | null;
}
export interface EnvLine {
  kind: 'water' | 'road';
  /** 폭(m) — widthFromOsm이 false면 종류별 일반값(추정) */
  width: number;
  widthFromOsm: boolean;
  bridge: boolean;
  path: XZ[];
  name: string | null;
}

export const ENV_AREAS: EnvArea[] = env.areas.map((a) => ({
  kind: a.k as AreaKind,
  ring: decodeRing(a.p),
  name: (a as { n?: string }).n ?? null,
}));

export const ENV_LINES: EnvLine[] = env.lines.map((l) => ({
  kind: l.k as EnvLine['kind'],
  width: l.w,
  widthFromOsm: l.ws === 'o',
  bridge: (l as { b?: number }).b === 1,
  path: decodeRing(l.p),
  name: (l as { n?: string }).n ?? null,
}));

export const ENV_INFO = { osmTimestamp: env.osmTimestamp, license: env.license, source: env.generatedFrom };

/** 이름 있는 하천 (예: 창곡천, 장지천) */
export const STREAM_NAMES = [...new Set(ENV_LINES.filter((l) => l.kind === 'water' && l.name).map((l) => l.name!))];
