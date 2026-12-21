// 보기 상태 ↔ 주소 해시 (#v=sun&d=2026-12-21&t=600&u=3201-1003&in=1, 단지 산책은 #walk=plaza — 예전 번호 #walk=1도 읽음)
// 해시를 쓰는 이유: GitHub Pages 정적 호스팅이라 경로·검색어를 서버가 처리하지 않고, 해시는 서버로 보내지지도 않음.
import { DONG_BY_ID, findUnit, parseUnitQuery, type UnitRef } from '../domain/model';
import type { ViewMode } from '../scene/Viewer';
import { WALK_PLACES } from '../domain/walk';
import { TYPE_REPRESENTATIVE } from '../domain/siteLinks';
import { UNIT_TYPES, type UnitType } from '../data/dongs';

const MAX_WALK_PLACE = WALK_PLACES.length;

export interface UrlState {
  view?: ViewMode;
  date?: string;
  /** KST 분 (0~1439) */
  minutes?: number;
  dong?: number;
  unit?: UnitRef;
  inside?: boolean;
  mirrored?: boolean;
  /** 단지 산책 출발 장소 번호 (1부터, WALK_PLACES 순서: 1 = 중앙광장, 2 = 주출입구, …) */
  walk?: number;
  /** 한 번만 적용하는 카메라 시점 (#cam=x,y,z,tx,ty,tz, m): 분양 조감도·투시도 그림에서 같은 방향으로 보기 위한 링크용.
   *  주소에 남기지 않는다(적용 뒤 사용자가 돌리면 의미가 없어짐) */
  cam?: CameraShot;
}

export interface CameraShot {
  pos: [number, number, number];
  target: [number, number, number];
}

const VIEWS: ViewMode[] = ['mass', 'units', 'sun', 'view'];
const VIEW_KEY: Record<ViewMode, string> = { mass: 'dong', units: 'unit', sun: 'sun', view: 'view' };

/** 내부 동 id(101~119) → 주소에 쓰는 대장 동 번호(3201~3219) */
const dongCode = (id: number) => String(3100 + id);

function parseDong(s: string): number | undefined {
  let n = Number(s);
  if (n >= 3201 && n <= 3219) n -= 3100;
  return DONG_BY_ID.has(n) ? n : undefined;
}

export function parseHash(hash: string): UrlState {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const out: UrlState = {};
  const v = p.get('v');
  const view = VIEWS.find((k) => VIEW_KEY[k] === v);
  if (view) out.view = view;
  const d = p.get('d');
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d))) out.date = d;
  const t = p.get('t');
  if (t && /^\d{1,4}$/.test(t) && Number(t) < 1440) out.minutes = Number(t);
  // #type=84: 주택형만 지정하면 그 주택형 대표 세대 안으로 (사이트 세대정보 쪽에서 오는 링크)
  const ty = p.get('type');
  const typeRef = !p.get('u') && ty && ty in UNIT_TYPES ? TYPE_REPRESENTATIVE[ty as UnitType] : null;
  const u = p.get('u') ?? typeRef;
  const ref = u ? parseUnitQuery(u) : null;
  if (ref && findUnit(ref)) {
    out.unit = ref;
    out.dong = ref.dong;
    if (p.get('in') === '1' || typeRef) {
      out.inside = true;
      if (p.get('m') === '1') out.mirrored = true;
    }
  } else {
    const dong = p.get('dong');
    const id = dong ? parseDong(dong) : undefined;
    if (id) out.dong = id;
  }
  const cam = p.get('cam')?.split(',').map(Number);
  if (cam && cam.length === 6 && cam.every((n) => Number.isFinite(n) && Math.abs(n) <= 5000))
    out.cam = { pos: [cam[0], cam[1], cam[2]], target: [cam[3], cam[4], cam[5]] };
  const w = p.get('walk');
  if (w && /^\d{1,2}$/.test(w) && Number(w) >= 1 && Number(w) <= MAX_WALK_PLACE) out.walk = Number(w);
  else if (w) {
    const i = WALK_PLACES.findIndex((pl) => pl.slug === w);
    if (i >= 0) out.walk = i + 1;
  }
  return out;
}

export function formatHash(s: UrlState): string {
  const p = new URLSearchParams();
  if (s.view && s.view !== 'mass') p.set('v', VIEW_KEY[s.view]);
  if (s.date) p.set('d', s.date);
  if (s.minutes !== undefined) p.set('t', String(Math.round(s.minutes) % 1440));
  if (s.unit) {
    p.set('u', `${dongCode(s.unit.dong)}-${s.unit.ho}`);
    if (s.inside) {
      p.set('in', '1');
      if (s.mirrored) p.set('m', '1');
    }
  } else if (s.dong) p.set('dong', dongCode(s.dong));
  if (s.walk) p.set('walk', WALK_PLACES[s.walk - 1]?.slug ?? String(s.walk));
  const q = p.toString();
  return q ? `#${q}` : '';
}
