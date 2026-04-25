/**
 * 식별자 검증 스크립트.
 * 코드(schema.prisma · error-code.enum.ts)의 식별자가 docs(erd · api)에 등장하는지 확인.
 * 도메인 작업 진입 전 매번 실행 권장 — `cd backend && npm run verify:identifiers`.
 *
 * 검증 방향: 코드 → docs (한 방향).
 *   docs에만 있는 식별자(=구현 미완)는 보고하지 않는다.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const SCHEMA_PATH = path.resolve(__dirname, '../prisma/schema.prisma');
const ERROR_CODE_PATH = path.resolve(__dirname, '../src/common/error-code.enum.ts');
const ERD_DIR = path.resolve(ROOT, 'docs/erd');
const API_DIR = path.resolve(ROOT, 'docs/api');

interface Mismatch {
  category: string;
  missing: string[];
}

const mismatches: Mismatch[] = [];

// ---- 1. Prisma 모델 필드 ↔ docs/erd ----

const ENTITY_TO_DOC: Record<string, string> = {
  Project: '01-project.md',
  DailyEntry: '02-daily-entry.md',
  Meal: '03-meal.md',
  Order: '04-order.md',
};
const SKIP_RELATION_FIELDS = new Set(['dailyEntries', 'orders', 'project', 'meals', 'dailyEntry']);

function extractPrismaFields(): Map<string, Set<string>> {
  const content = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  const result = new Map<string, Set<string>>();
  const modelRe = /^model\s+(\w+)\s*\{([\s\S]*?)\n\}/gm;
  for (const match of content.matchAll(modelRe)) {
    const [, name, body] = match;
    const fields = new Set<string>();
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//') || line.startsWith('@@')) continue;
      const fieldMatch = line.match(/^(\w+)\s+/);
      if (fieldMatch) fields.add(fieldMatch[1]);
    }
    result.set(name, fields);
  }
  return result;
}

const prismaModels = extractPrismaFields();
for (const [model, codeFields] of prismaModels) {
  const docFile = ENTITY_TO_DOC[model];
  if (!docFile) continue;
  const docContent = fs.readFileSync(path.resolve(ERD_DIR, docFile), 'utf-8');
  const missing: string[] = [];
  for (const field of codeFields) {
    if (SKIP_RELATION_FIELDS.has(field)) continue;
    const re = new RegExp('\\b' + field + '\\b');
    if (!re.test(docContent)) missing.push(field);
  }
  if (missing.length > 0) mismatches.push({ category: `${model} 필드 (docs/erd 미등장)`, missing });
}

// ---- 2. enum 값 ↔ docs/erd ----

const ENUM_TO_DOC: Record<string, { values: string[]; file: string }> = {
  ProjectStatus: { values: ['active', 'completed'], file: '01-project.md' },
  MealSlot: { values: ['breakfast', 'lunch', 'dinner', 'snack'], file: '03-meal.md' },
  OrderStatus: { values: ['pending', 'processing', 'completed', 'cancelled'], file: '04-order.md' },
};
for (const [enumName, { values, file }] of Object.entries(ENUM_TO_DOC)) {
  const content = fs.readFileSync(path.resolve(ERD_DIR, file), 'utf-8');
  const missing = values.filter((v) => !content.includes(v));
  if (missing.length > 0) mismatches.push({ category: `${enumName} 값 (docs/erd 미등장)`, missing });
}

// ---- 3. ErrorCode ↔ docs/api ----

function extractErrorCodes(): Set<string> {
  const content = fs.readFileSync(ERROR_CODE_PATH, 'utf-8');
  const result = new Set<string>();
  const re = /(\w+)\s*=\s*'(\w+)'/g;
  for (const match of content.matchAll(re)) {
    if (match[1] === match[2]) result.add(match[1]);
  }
  return result;
}

const errorCodes = extractErrorCodes();
const apiFiles = fs
  .readdirSync(API_DIR)
  .filter((f) => f.endsWith('.md'))
  .map((f) => fs.readFileSync(path.resolve(API_DIR, f), 'utf-8'));
const missingCodes: string[] = [];
for (const code of errorCodes) {
  const found = apiFiles.some((c) => c.includes(code));
  if (!found) missingCodes.push(code);
}
if (missingCodes.length > 0) mismatches.push({ category: 'ErrorCode (docs/api 미등장)', missing: missingCodes });

// ---- 결과 ----

if (mismatches.length === 0) {
  console.log('✅ 식별자 검증 통과 — Prisma 모델 + enum + ErrorCode 가 docs와 일치합니다.');
  process.exit(0);
}

console.error('❌ 식별자 불일치 발견:\n');
for (const m of mismatches) {
  console.error(`  ▸ ${m.category}`);
  for (const item of m.missing) console.error(`      - ${item}`);
  console.error('');
}
console.error('docs/와 코드 양쪽을 다시 확인하세요.');
process.exit(1);
