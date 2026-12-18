// Vercel Serverless Function + Weekday 09:00 TSİ Cron Job
// Generates a ~1-page A4 Turkish CIO Daily Strategic Compass using Google Gemini (with Google Search grounding)
// + live market quotes + live Firestore portfolio/alerts, and publishes directly to Firestore `daily_compass/{YYYY-MM-DD}`.

const PROJECT_ID = 'hakan-bloomberg';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function getIstanbulDateISO() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const y = parts.find(p => p.type === 'year')?.value;
  const m = parts.find(p => p.type === 'month')?.value;
  const d = parts.find(p => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function getIstanbulDateTurkishLong() {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long'
  }).format(new Date());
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

function readFsStr(field) {
  return field?.stringValue ?? '';
}

function readFsNum(field) {
  if (field?.doubleValue !== undefined) return Number(field.doubleValue);
  if (field?.integerValue !== undefined) return Number(field.integerValue);
  return 0;
}

async function fetchYahooQuote(symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2d`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    const price = Number(meta.regularMarketPrice || meta.chartPreviousClose || 0);
    const prev = Number(meta.chartPreviousClose || meta.previousClose || price);
    const chgPct = prev > 0 ? ((price - prev) / prev) * 100 : 0;
    return { symbol, price, chgPct: Number(chgPct.toFixed(2)) };
  } catch {
    return null;
  }
}

async function fetchLiveMarketSnapshot() {
  const symbols = [
    { key: 'BIST100', sym: 'XU100.IS' },
    { key: 'USDTRY', sym: 'USDTRY=X' },
    { key: 'SP500', sym: '^GSPC' },
    { key: 'NASDAQ', sym: '^IXIC' },
    { key: 'US10Y', sym: '^TNX' },
    { key: 'DXY', sym: 'DX-Y.NYB' },
    { key: 'VIX', sym: '^VIX' },
    { key: 'ONS_ALTIN', sym: 'GC=F' },
    { key: 'BRENT', sym: 'BZ=F' },
    { key: 'NIKKEI', sym: '^N225' },
    { key: 'KOSPI', sym: '^KS11' },
    { key: 'BTC', sym: 'BTC-USD' }
  ];

  const results = await Promise.all(symbols.map(s => fetchYahooQuote(s.sym)));
  const snap = {};
  symbols.forEach((s, idx) => {
    if (results[idx]) snap[s.key] = results[idx];
  });
  return snap;
}

async function fetchFirestorePortfolioContext() {
  try {
    const [holdRes, alertRes] = await Promise.all([
      fetch(`${FIRESTORE_BASE}/holdings`, { signal: AbortSignal.timeout(5000) }),
      fetch(`${FIRESTORE_BASE}/price_alerts`, { signal: AbortSignal.timeout(5000) })
    ]);

    const holdings = [];
    if (holdRes.ok) {
      const hJson = await holdRes.json();
      (hJson.documents || []).forEach(doc => {
        const f = doc.fields || {};
        const ticker = readFsStr(f.ticker);
        const shares = readFsNum(f.shares);
        const avgCost = readFsNum(f.avg_cost);
        const curr = readFsStr(f.currency) || 'USD';
        const type = readFsStr(f.type) || 'Hisse';
        if (ticker && shares > 0) {
          holdings.push({ ticker, shares, avgCost, curr, type });
        }
      });
    }

    const alerts = [];
    if (alertRes.ok) {
      const aJson = await alertRes.json();
      (aJson.documents || []).forEach(doc => {
        const f = doc.fields || {};
        const muted = f.muted?.booleanValue === true;
        if (muted) return;
        alerts.push({
          ticker: readFsStr(f.ticker),
          condition: readFsStr(f.condition),
          targetPrice: readFsNum(f.targetPrice),
          trailPct: readFsNum(f.trailPct),
          currency: readFsStr(f.currency),
          note: readFsStr(f.note)
        });
      });
    }

    return { holdings, alerts };
  } catch {
    return { holdings: [], alerts: [] };
  }
}

async function fetchHeadlinesRSS() {
  const feeds = [
    'https://news.google.com/rss/search?q=BIST+100+OR+TCMB+OR+ekonomi+when:1d&hl=tr&gl=TR&ceid=TR:tr',
    'https://news.google.com/rss/search?q=stock+market+OR+Federal+Reserve+OR+oil+OR+gold+geopolitics+when:1d&hl=en-US&gl=US&ceid=US:en'
  ];
  const titles = [];
  await Promise.all(
    feeds.map(async url => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) return;
        const xml = await res.text();
        const matches = [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi)];
        matches.slice(0, 8).forEach(m => {
          const clean = m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
          if (clean && !clean.startsWith('Google News')) titles.push(clean);
        });
      } catch {}
    })
  );
  return titles.slice(0, 14);
}

function extractJsonBlock(rawText = '') {
  const trimmed = String(rawText || '').trim();
  // Strip ```json ... ``` fences if present
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain valid JSON object.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function discoverFlashModels(apiKey) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = (json.models || [])
      .filter(m =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini.*flash/i.test(m.name || '') &&
        !/image|audio|tts|thinking-exp|lite-preview/i.test(m.name || '')
      )
      .map(m => String(m.name).replace(/^models\//, ''))
      .sort((a, b) => b.localeCompare(a));
    return list.slice(0, 4);
  } catch {
    return [];
  }
}

async function callGeminiCompass(apiKey, promptText) {
  const seedModels = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
  const discovered = await discoverFlashModels(apiKey);
  const models = [...new Set([...seedModels, ...discovered])];
  let lastError = null;

  for (const model of models) {
    // First try WITH Google Search grounding for freshest real-time geopolitics & earnings
    const attempts = [
      {
        body: {
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 4096 }
        }
      },
      {
        body: {
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json'
          }
        }
      }
    ];

    for (const attempt of attempts) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(attempt.body),
          signal: AbortSignal.timeout(35000)
        });
        if (!res.ok) {
          const errTxt = await res.text();
          lastError = `${model} HTTP ${res.status}: ${errTxt.slice(0, 220)}`;
          if (res.status === 404) break; // Model doesn't exist, skip second attempt on same model
          continue;
        }
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts
          ?.map(p => p.text || '')
          .join('\n')
          .trim();
        if (!text) {
          lastError = `${model}: empty text response`;
          continue;
        }
        const parsed = extractJsonBlock(text);
        if (parsed && parsed.editionTitle && parsed.globalSection) {
          return { parsed, model };
        }
        lastError = `${model}: missing required JSON keys`;
      } catch (e) {
        lastError = `${model}: ${e.message}`;
      }
    }
  }

  throw new Error(lastError || 'Gemini compass generation failed.');
}

async function publishToFirestore(docId, payload) {
  const fields = {};
  for (const [k, v] of Object.entries(payload)) {
    fields[k] = toFirestoreValue(v);
  }
  const url = `${FIRESTORE_BASE}/daily_compass/${docId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore write error (${res.status}): ${txt.slice(0, 200)}`);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      status: 'missing_key',
      message: 'Vercel ortam değişkenlerine ücretsiz GEMINI_API_KEY tanımlanması gerekiyor.'
    });
  }

  try {
    const todayISO = getIstanbulDateISO();
    const todayLongTR = getIstanbulDateTurkishLong();
    const force = req.query?.force === '1' || req.method === 'POST';

    // If not forced (e.g. automatic check), avoid overwriting an already-published compass for today
    if (!force && req.query?.cron !== '1') {
      const checkRes = await fetch(`${FIRESTORE_BASE}/daily_compass/${todayISO}`, {
        signal: AbortSignal.timeout(4000)
      }).catch(() => null);
      if (checkRes && checkRes.ok) {
        const existing = await checkRes.json();
        if (existing?.fields?.editionTitle?.stringValue) {
          return res.status(200).json({
            status: 'exists',
            date: todayISO,
            title: existing.fields.editionTitle.stringValue
          });
        }
      }
    }

    // Gather live context in parallel
    const [marketSnap, portCtx, rssHeadlines] = await Promise.all([
      fetchLiveMarketSnapshot(),
      fetchFirestorePortfolioContext(),
      fetchHeadlinesRSS()
    ]);

    const marketLines = Object.entries(marketSnap)
      .map(([k, v]) => `${k}: ${v.price} (${v.chgPct >= 0 ? '+' : ''}${v.chgPct}%)`)
      .join(' | ');

    const topTickers = portCtx.holdings
      .map(h => h.ticker)
      .slice(0, 15)
      .join(', ');

    const alertLines = portCtx.alerts
      .slice(0, 8)
      .map(a => `${a.ticker} (${a.condition}: ${a.condition === 'trailing' ? `-%${a.trailPct}` : `${a.currency === 'TRY' ? '₺' : '$'}${a.targetPrice}`}${a.note ? ` — ${a.note}` : ''})`)
      .join('; ');

    const prompt = `Sen kıdemli bir Kurumsal Baş Yatırım Görevlisi (CIO) ve makro stratejistsin.
Bugünün tarihi: ${todayLongTR} (${todayISO}).
Yatırımcı için (58 yaşında, sermaye koruma + dengeli reel büyüme odaklı; kesinlikle yatırım tavsiyesi vermeden, tamamen stratejik analiz ve risk disiplini diliyle) tam ~1 A4 sayfa (480-600 kelime) derinliğinde, gürültüden arındırılmış TÜRKÇE "Günün Stratejik Pusulası & Neden-Sonuç Analizi" hazırla.

CANLI PİYASA VERİLERİ:
${marketLines || 'Canlı veri alınamadı, güncel piyasa durumunu web aramasıyla doğrula.'}

YATIRIMCININ PORTFÖY HİSSELERİ (BES fonlarından bahsetme):
${topTickers || 'NVDA, AVGO, MU, DRAM, BE, ANT, BYDNR, XAUT'}

AKTİF ALARMLAR:
${alertLines || 'Standart stop ve iz süren stop disiplini aktif.'}

GÜNCEL RSS BAŞLIKLARI (BAĞLAM):
${rssHeadlines.map((h, i) => `${i + 1}. ${h}`).join('\n')}

GÖREVİN:
1. Bugünün (${todayLongTR}) gerçek küresel makro, merkez bankası (Fed/ECB/BoE/BoJ), jeopolitik/enerji, ABD teknoloji/bilanço ve Türkiye/BIST/TCMB gelişmelerini sentezle.
2. Yalnızca kuru haber özetleme — MUTLAKA "Neden ➔ Sonuç ➔ Varlık / Portföy Etkisi" mantıksal zincirini kur.
3. SADECE geçerli bir JSON nesnesi döndür (başka hiçbir açıklama, markdown veya ekstra metin yazma).

JSON ŞEMASI:
{
  "editionTitle": "Günün ana temasını özetleyen güçlü, net Türkçe manşet (max 95 karakter)",
  "themeSummary": "2 cümlelik net çerçeve özeti",
  "regimeTag": "KISA BÜYÜK HARF REJİM ETİKETİ (örn. YÜKSEK VOLATİLİTE • TEMKİNLİ DENGE)",
  "tags": ["4 ila 6 kısa tema etiketi"],
  "globalSection": "Küresel makro, merkez bankaları, jeopolitik ve ABD/Asya teknoloji eksenini anlatan 2 veya 3 akıcı paragraf (paragrafları \\n\\n ile ayır)",
  "turkeySection": "Türkiye ekonomisi, TCMB, BIST 100 ve Altın/Kur kalkanını anlatan 2 akıcı paragraf (paragrafları \\n\\n ile ayır)",
  "causalMatrix": [
    {
      "cause": "Gelişme (Neden)",
      "effect": "Piyasa mekanizması (Sonuç)",
      "impact": "Varlık sınıfları ve yatırımcının portföy stratejisine etkisi",
      "direction": "risk | opportunity | neutral"
    }
  ],
  "compassRules": [
    {
      "title": "Kısa, net kural başlığı",
      "detail": "1-2 cümlelik somut risk yönetimi ve disiplin kuralı"
    }
  ]
}
Not: causalMatrix tam 4 satır, compassRules tam 3 madde olsun.`;

    const { parsed, model } = await callGeminiCompass(apiKey, prompt);

    const payload = {
      date: todayISO,
      editionTitle: String(parsed.editionTitle || '').trim(),
      themeSummary: String(parsed.themeSummary || '').trim(),
      regimeTag: String(parsed.regimeTag || 'TEMKİNLİ DENGE').trim(),
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 6) : [],
      globalSection: String(parsed.globalSection || '').trim(),
      turkeySection: String(parsed.turkeySection || '').trim(),
      causalMatrix: Array.isArray(parsed.causalMatrix)
        ? parsed.causalMatrix.slice(0, 5).map(r => ({
            cause: String(r.cause || ''),
            effect: String(r.effect || ''),
            impact: String(r.impact || ''),
            direction: ['risk', 'opportunity', 'neutral'].includes(r.direction) ? r.direction : 'neutral'
          }))
        : [],
      compassRules: Array.isArray(parsed.compassRules)
        ? parsed.compassRules.slice(0, 4).map(r => ({
            title: String(r.title || ''),
            detail: String(r.detail || '')
          }))
        : [],
      sourceLabel: `Bulut CIO Pusula (${model}) • ${todayISO}`,
      updatedAt: new Date().toISOString()
    };

    await publishToFirestore(todayISO, payload);

    return res.status(200).json({
      status: 'success',
      date: todayISO,
      model,
      title: payload.editionTitle
    });
  } catch (err) {
    console.error('[generate-compass] error:', err);
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'Bülten üretimi sırasında hata oluştu.'
    });
  }
}
