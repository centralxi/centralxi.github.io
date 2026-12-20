// dongs.ts(배치도 전사) → src/data/dongs_layout.json (Python 스크립트 입력용). Node 24 타입 제거 실행 사용.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { DONG_LAYOUTS } = await import('../src/data/dongs.ts');
writeFileSync(join(root, 'src/data/dongs_layout.json'), JSON.stringify(DONG_LAYOUTS, null, 1) + '\n');
console.log(`${DONG_LAYOUTS.length}개 동 → src/data/dongs_layout.json`);
