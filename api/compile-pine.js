// Serverless AI Pine Script -> H₂B JavaScript Indicator Compiler
// Converts user-pasted TradingView Pine Script (v4/v5/v6) into a safe, self-contained JS function
// using our built-in `ta.*` technical analysis engine.

async function callGeminiCompiler(apiKey, pineCode) {
  const prompt = `You are a quantitative Pine Script to JavaScript compiler for a TradingView Lightweight Charts web app.
Convert the following Pine Script code into a clean, synchronous JavaScript function BODY that receives THREE arguments:
- \`candles\` (array of {time, open, high, low, close, volume})
- \`ta\` (helper object)
- \`inputs\` (object with user-editable parameter values keyed by each input's \`key\`, fallback to default if undefined)

AVAILABLE \`ta\` PROPERTIES & FUNCTIONS (all return arrays of length candles.length, null where warmup):
- ta.open, ta.high, ta.low, ta.close, ta.volume, ta.hl2, ta.hlc3, ta.ohlc4 (number[])
- ta.sma(src, len), ta.ema(src, len), ta.rma(src, len), ta.wma(src, len), ta.stdev(src, len), ta.tr()
- ta.atr(len), ta.rsi(src, len), ta.roc(src, len), ta.highest(src, len), ta.lowest(src, len)
- ta.pivothigh(src, left, right), ta.pivotlow(src, left, right), ta.barssince(cond), ta.valuewhen(cond, src, occ)
- ta.crossover(a, b), ta.crossunder(a, b), ta.cross(a, b) (boolean[])
- ta.supertrend(factor, atrPeriod) -> { line: number[], dir: number[] }

REQUIREMENTS:
1. Extract EVERY Pine Script \`input.*\` parameter (lengths, multipliers, thresholds, booleans, colors) into the \`inputs\` metadata array so the user can edit them live in a TradingView-style Settings popup!
2. Inside \`jsBody\`, ALWAYS read those parameters from \`inputs.<key> ?? <default>\` (e.g., \`const len = Number(inputs.len ?? 14);\`).
3. The JS function body MUST end with \`return { plots: [...], markers: [...], boxes: [...], hlines: [...] };\`
4. Each plot item: \`{ name: "Label", color: "#hex", lineWidth: 2, data: [{ time: candles[i].time, value: num }, ...] }\` (skip null/NaN values).
5. Optional markers for buy/sell signals: \`{ time: candles[i].time, position: "belowBar" | "aboveBar", color: "#10b981" | "#ef4444", shape: "arrowUp" | "arrowDown", text: "AL" | "SAT" }\`.
6. Optional boxes (for shaded zones/FVG/order blocks/S&R): \`{ leftTime: candles[i].time, rightTime: candles[j].time, top: num, bottom: num, color: "rgba(0,230,119,0.25)" }\`.
7. Optional hlines: \`{ price: num, color: "#94a3b8", title: "Level" }\`.
8. Do NOT use fetch, window, document, DOM, or external libraries. Pure math only.
9. Return ONLY a valid JSON object (no markdown fences, no commentary):
{
  "name": "Short indicator name from Pine indicator()/study()",
  "overlay": true or false,
  "summary": "1-sentence Turkish description of what this indicator plots",
  "inputs": [
    { "key": "len", "label": "Uzunluk", "type": "int", "default": 14, "min": 1, "max": 500, "step": 1 },
    { "key": "mult", "label": "Çarpan", "type": "float", "default": 2.0, "min": 0.1, "max": 20, "step": 0.1 },
    { "key": "showSignals", "label": "Sinyalleri Göster", "type": "bool", "default": true },
    { "key": "lineColor", "label": "Çizgi Rengi", "type": "color", "default": "#38bdf8" }
  ],
  "jsBody": "pure JavaScript function body string"
}

PINE SCRIPT INPUT:
${String(pineCode).slice(0, 9500)}`;

  const models = ['gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-2.5-flash'];
  let lastErr = '';

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.15,
              maxOutputTokens: 4096,
              responseMimeType: 'application/json'
            }
          }),
          signal: AbortSignal.timeout(22000)
        }
      );
      if (!res.ok) {
        lastErr = `${model} HTTP ${res.status}`;
        continue;
      }
      const json = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim();
      if (!rawText) continue;
      const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const candidate = fenced ? fenced[1].trim() : rawText;
      const first = candidate.indexOf('{');
      const last = candidate.lastIndexOf('}');
      if (first === -1 || last <= first) continue;
      const parsed = JSON.parse(candidate.slice(first, last + 1));
      if (parsed && parsed.jsBody) {
        return { parsed, model };
      }
    } catch (e) {
      lastErr = `${model}: ${e.message}`;
    }
  }
  throw new Error(lastErr || 'Pine Script derlenemedi.');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      status: 'missing_key',
      message: 'GEMINI_API_KEY tanımlı değil.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const pineCode = String(body.pineCode || '').trim();
    if (!pineCode || pineCode.length < 15) {
      return res.status(400).json({ status: 'error', message: 'Lütfen geçerli bir Pine Script kodu yapıştırın.' });
    }

    const { parsed, model } = await callGeminiCompiler(apiKey, pineCode);
    const normalizedInputs = Array.isArray(parsed.inputs)
      ? parsed.inputs
          .filter(inp => inp && inp.key)
          .slice(0, 20)
          .map(inp => ({
            key: String(inp.key).replace(/[^a-zA-Z0-9_]/g, ''),
            label: String(inp.label || inp.key).slice(0, 48),
            type: ['int', 'float', 'bool', 'color'].includes(inp.type) ? inp.type : 'float',
            default: inp.default,
            min: inp.min != null ? Number(inp.min) : undefined,
            max: inp.max != null ? Number(inp.max) : undefined,
            step: inp.step != null ? Number(inp.step) : undefined
          }))
      : [];

    const defaultInputValues = {};
    normalizedInputs.forEach(inp => {
      defaultInputValues[inp.key] = inp.default;
    });

    return res.status(200).json({
      status: 'success',
      model,
      indicator: {
        name: String(parsed.name || 'Özel Pine İndikatör').slice(0, 60),
        overlay: parsed.overlay !== false,
        summary: String(parsed.summary || 'Pine Script dönüşümü'),
        inputs: normalizedInputs,
        inputValues: defaultInputValues,
        jsBody: String(parsed.jsBody)
      }
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Derleme hatası' });
  }
}
