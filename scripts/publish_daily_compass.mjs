import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_ID = 'hakan-bloomberg';
const INPUT_PATH = path.join(__dirname, 'latest_compass.json');

function getTodayISO() {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toFirestoreValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (Array.isArray(v)) {
    return { arrayValue: { values: v.map(toFirestoreValue) } };
  }
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) {
      fields[k] = toFirestoreValue(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

async function main() {
  if (!fs.existsSync(INPUT_PATH)) {
    throw new Error(`Input file not found: ${INPUT_PATH}`);
  }
  const raw = fs.readFileSync(INPUT_PATH, 'utf8');
  const data = JSON.parse(raw);

  const docId = (data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) ? data.date : getTodayISO();
  if (!data.editionTitle || !data.globalSection) {
    throw new Error('Compass JSON must include editionTitle and globalSection.');
  }

  const payload = {
    date: docId,
    editionTitle: String(data.editionTitle).trim(),
    themeSummary: String(data.themeSummary || '').trim(),
    regimeTag: String(data.regimeTag || 'TEMKİNLİ DENGE').trim(),
    tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 6) : [],
    globalSection: String(data.globalSection).trim(),
    turkeySection: String(data.turkeySection || '').trim(),
    causalMatrix: Array.isArray(data.causalMatrix)
      ? data.causalMatrix.map(r => ({
          cause: String(r.cause || ''),
          effect: String(r.effect || ''),
          impact: String(r.impact || ''),
          direction: ['risk', 'opportunity', 'neutral'].includes(r.direction) ? r.direction : 'neutral'
        }))
      : [],
    compassRules: Array.isArray(data.compassRules)
      ? data.compassRules.map(r => ({
          title: String(r.title || ''),
          detail: String(r.detail || '')
        }))
      : [],
    sourceLabel: String(data.sourceLabel || `CIO Editöryal Pusula • ${docId} Otomatik Sabah Analizi`),
    updatedAt: new Date().toISOString()
  };

  const fields = {};
  for (const [k, v] of Object.entries(payload)) {
    fields[k] = toFirestoreValue(v);
  }

  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/daily_compass/${docId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore publish failed (${res.status}): ${txt}`);
  }

  console.log(`OK: Published daily_compass/${docId} -> "${payload.editionTitle}"`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
