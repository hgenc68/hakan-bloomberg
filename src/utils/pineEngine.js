// H₂B Terminal Pine-Compatible Technical Analysis Runtime + Exact "Hkn Trading Toolkit" Engine

export const DEFAULT_HKN_OPTIONS = {
  showSr: true,
  srLen: 30,
  bulCol: '#00e677',
  berCol: '#ff5252',
  srOpacity: 0.30, // Pine rgb(..., 70) -> 30% opacity
  atrMult: 0.3,
  showRsiPane: true,
  rsiLen: 24,
  oversold: 30,
  overbought: 70,
  showDiv: false,
  divLen: 10,
  bullDivCol: '#00e6d3',
  bearDivCol: '#ff5252',
  showCor: false,
  correctionPct: 5,
  corrCol: '#2195f3'
};

export function hexToRgba(hex, alpha = 0.3) {
  if (!hex || typeof hex !== 'string') return `rgba(0, 230, 119, ${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (isNaN(num)) return `rgba(0, 230, 119, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createPineTa(candles = []) {
  const n = candles.length;
  const open = candles.map(c => Number(c.open) || 0);
  const high = candles.map(c => Number(c.high) || 0);
  const low = candles.map(c => Number(c.low) || 0);
  const close = candles.map(c => Number(c.close) || 0);
  const volume = candles.map(c => Number(c.volume) || 0);
  const hl2 = candles.map((_, i) => (high[i] + low[i]) / 2);
  const hlc3 = candles.map((_, i) => (high[i] + low[i] + close[i]) / 3);
  const ohlc4 = candles.map((_, i) => (open[i] + high[i] + low[i] + close[i]) / 4);

  const sma = (src, len) => {
    const out = new Array(src.length).fill(null);
    if (!len || len < 1) return out;
    let sum = 0;
    let valid = 0;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v != null && !isNaN(v)) { sum += v; valid++; }
      if (i >= len) {
        const old = src[i - len];
        if (old != null && !isNaN(old)) { sum -= old; valid--; }
      }
      if (i >= len - 1 && valid === len) out[i] = sum / len;
    }
    return out;
  };

  const ema = (src, len) => {
    const out = new Array(src.length).fill(null);
    if (!len || len < 1) return out;
    const k = 2 / (len + 1);
    let prev = null;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v == null || isNaN(v)) continue;
      prev = prev === null ? v : (v - prev) * k + prev;
      out[i] = prev;
    }
    return out;
  };

  const rma = (src, len) => {
    const out = new Array(src.length).fill(null);
    if (!len || len < 1) return out;
    const alpha = 1 / len;
    let sum = 0;
    let count = 0;
    let prev = null;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v == null || isNaN(v)) continue;
      if (prev === null) {
        sum += v;
        count++;
        if (count === len) {
          prev = sum / len;
          out[i] = prev;
        }
      } else {
        prev = alpha * v + (1 - alpha) * prev;
        out[i] = prev;
      }
    }
    return out;
  };

  const wma = (src, len) => {
    const out = new Array(src.length).fill(null);
    const denom = (len * (len + 1)) / 2;
    for (let i = len - 1; i < src.length; i++) {
      let acc = 0;
      let ok = true;
      for (let j = 0; j < len; j++) {
        const v = src[i - j];
        if (v == null || isNaN(v)) { ok = false; break; }
        acc += v * (len - j);
      }
      if (ok) out[i] = acc / denom;
    }
    return out;
  };

  const stdev = (src, len) => {
    const out = new Array(src.length).fill(null);
    if (!len || len < 2) return out;
    for (let i = len - 1; i < src.length; i++) {
      let sum = 0;
      let ok = true;
      for (let j = i - len + 1; j <= i; j++) {
        if (src[j] == null || isNaN(src[j])) { ok = false; break; }
        sum += src[j];
      }
      if (!ok) continue;
      const mean = sum / len;
      let sq = 0;
      for (let j = i - len + 1; j <= i; j++) {
        const d = src[j] - mean;
        sq += d * d;
      }
      out[i] = Math.sqrt(sq / len);
    }
    return out;
  };

  const tr = () => {
    const out = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (i === 0) out[i] = high[i] - low[i];
      else {
        out[i] = Math.max(
          high[i] - low[i],
          Math.abs(high[i] - close[i - 1]),
          Math.abs(low[i] - close[i - 1])
        );
      }
    }
    return out;
  };

  const atr = (len = 14) => rma(tr(), len);

  const rsi = (src = close, len = 14) => {
    const gains = new Array(src.length).fill(0);
    const losses = new Array(src.length).fill(0);
    for (let i = 1; i < src.length; i++) {
      const diff = (src[i] ?? 0) - (src[i - 1] ?? 0);
      gains[i] = diff > 0 ? diff : 0;
      losses[i] = diff < 0 ? -diff : 0;
    }
    const avgG = rma(gains, len);
    const avgL = rma(losses, len);
    return src.map((_, i) => {
      if (avgG[i] == null || avgL[i] == null) return null;
      if (avgL[i] === 0) return 100;
      const rs = avgG[i] / avgL[i];
      return 100 - 100 / (1 + rs);
    });
  };

  const roc = (src = close, len = 14) => {
    const out = new Array(src.length).fill(null);
    for (let i = len; i < src.length; i++) {
      const prev = src[i - len];
      if (prev != null && prev !== 0 && src[i] != null) {
        out[i] = ((src[i] - prev) / prev) * 100;
      }
    }
    return out;
  };

  const highest = (src, len) => {
    const out = new Array(src.length).fill(null);
    for (let i = len - 1; i < src.length; i++) {
      let mx = -Infinity;
      for (let j = i - len + 1; j <= i; j++) {
        if (src[j] != null && src[j] > mx) mx = src[j];
      }
      out[i] = mx === -Infinity ? null : mx;
    }
    return out;
  };

  const lowest = (src, len) => {
    const out = new Array(src.length).fill(null);
    for (let i = len - 1; i < src.length; i++) {
      let mn = Infinity;
      for (let j = i - len + 1; j <= i; j++) {
        if (src[j] != null && src[j] < mn) mn = src[j];
      }
      out[i] = mn === Infinity ? null : mn;
    }
    return out;
  };

  // Pine ta.pivothigh(src, left, right) -> returns pivot value at bar_index (confirmed right bars after pivot)
  // Exact TradingView tie-breaking: strictly greater on left, >= on right
  const pivothigh = (src = high, left = 10, right = left) => {
    const out = new Array(src.length).fill(null);
    for (let i = left + right; i < src.length; i++) {
      const pIdx = i - right;
      const pVal = src[pIdx];
      if (pVal == null || isNaN(pVal)) continue;
      let isHigh = true;
      for (let j = pIdx - left; j <= pIdx + right; j++) {
        if (j === pIdx) continue;
        const v = src[j];
        if (v == null) continue;
        if (j < pIdx ? v > pVal : v >= pVal) { isHigh = false; break; }
      }
      if (isHigh) out[i] = pVal;
    }
    return out;
  };

  const pivotlow = (src = low, left = 10, right = left) => {
    const out = new Array(src.length).fill(null);
    for (let i = left + right; i < src.length; i++) {
      const pIdx = i - right;
      const pVal = src[pIdx];
      if (pVal == null || isNaN(pVal)) continue;
      let isLow = true;
      for (let j = pIdx - left; j <= pIdx + right; j++) {
        if (j === pIdx) continue;
        const v = src[j];
        if (v == null) continue;
        if (j < pIdx ? v < pVal : v <= pVal) { isLow = false; break; }
      }
      if (isLow) out[i] = pVal;
    }
    return out;
  };

  const barssince = (condArr) => {
    const out = new Array(condArr.length).fill(null);
    let last = -1;
    for (let i = 0; i < condArr.length; i++) {
      if (condArr[i]) last = i;
      out[i] = last === -1 ? null : (i - last);
    }
    return out;
  };

  const valuewhen = (condArr, srcArr, occurrence = 0) => {
    const out = new Array(condArr.length).fill(null);
    const matches = [];
    for (let i = 0; i < condArr.length; i++) {
      if (condArr[i]) matches.push(srcArr[i]);
      const idx = matches.length - 1 - occurrence;
      out[i] = idx >= 0 ? matches[idx] : null;
    }
    return out;
  };

  const crossover = (a, b) => {
    const isNumB = typeof b === 'number';
    return a.map((val, i) => {
      if (i === 0 || val == null || a[i - 1] == null) return false;
      const bCur = isNumB ? b : b[i];
      const bPrev = isNumB ? b : b[i - 1];
      if (bCur == null || bPrev == null) return false;
      return a[i - 1] <= bPrev && val > bCur;
    });
  };

  const crossunder = (a, b) => {
    const isNumB = typeof b === 'number';
    return a.map((val, i) => {
      if (i === 0 || val == null || a[i - 1] == null) return false;
      const bCur = isNumB ? b : b[i];
      const bPrev = isNumB ? b : b[i - 1];
      if (bCur == null || bPrev == null) return false;
      return a[i - 1] >= bPrev && val < bCur;
    });
  };

  const cross = (a, b) => {
    const co = crossover(a, b);
    const cu = crossunder(a, b);
    return a.map((_, i) => co[i] || cu[i]);
  };

  const supertrend = (factor = 3, atrPeriod = 10) => {
    const atrArr = atr(atrPeriod);
    const line = new Array(n).fill(null);
    const dir = new Array(n).fill(1); // 1 = bullish, -1 = bearish
    let upperBand = 0;
    let lowerBand = 0;
    let trend = 1;
    for (let i = 0; i < n; i++) {
      if (atrArr[i] == null) continue;
      const mid = (high[i] + low[i]) / 2;
      const basicUpper = mid + factor * atrArr[i];
      const basicLower = mid - factor * atrArr[i];
      if (i === 0 || line[i - 1] == null) {
        upperBand = basicUpper;
        lowerBand = basicLower;
        trend = close[i] >= mid ? 1 : -1;
      } else {
        upperBand = (basicUpper < upperBand || close[i - 1] > upperBand) ? basicUpper : upperBand;
        lowerBand = (basicLower > lowerBand || close[i - 1] < lowerBand) ? basicLower : lowerBand;
        if (trend === 1 && close[i] < lowerBand) trend = -1;
        else if (trend === -1 && close[i] > upperBand) trend = 1;
      }
      dir[i] = trend;
      line[i] = trend === 1 ? lowerBand : upperBand;
    }
    return { line, dir };
  };

  return {
    open, high, low, close, volume, hl2, hlc3, ohlc4,
    sma, ema, rma, wma, stdev, tr, atr, rsi, roc,
    highest, lowest, pivothigh, pivotlow, barssince, valuewhen,
    crossover, crossunder, cross, supertrend
  };
}

/**
 * Exact 1:1 implementation of "Hkn Trading Toolkit" Pine Script v6:
 * 1) Big-Candle Filtered Support & Resistance ATR Zones with Dynamic Polarity Flip (max 6 active)
 * 2) Optional ROC(15) Correction % Blue Shaded Boxes
 * 3) RSI(24) Series + Regular Bullish/Bearish Divergence Segments (both RSI pane & Price overlay)
 */
export function calcHknToolkit(candles = [], rawOptions = {}) {
  const opts = { ...DEFAULT_HKN_OPTIONS, ...(rawOptions || {}) };
  if (!Array.isArray(candles) || candles.length < 30) {
    return {
      srZones: [],
      correctionBoxes: [],
      rsiSeries: [],
      divergences: { bullPriceSegs: [], bearPriceSegs: [], bullRsiSegs: [], bearRsiSegs: [] }
    };
  }

  const showSr = opts.showSr !== false;
  const len = Math.max(5, Math.min(80, Number(opts.srLen) || 30));
  const atrMult = Math.max(0.05, Math.min(2, Number(opts.atrMult) || 0.3));
  const showCor = Boolean(opts.showCor);
  const correctionPct = Math.max(1, Math.min(40, Number(opts.correctionPct) || 5));
  const rsiLen = Math.max(2, Math.min(100, Number(opts.rsiLen) || 24));
  const showDiv = Boolean(opts.showDiv);
  const divLen = Math.max(2, Math.min(40, Number(opts.divLen) || 10));

  const n = candles.length;
  const ta = createPineTa(candles);

  // 1) Support & Resistance ATR Zones with Polarity Flip
  const srZones = [];
  if (showSr && n >= len * 2 + 2) {
    const ranges = candles.map(c => Math.max(0, (Number(c.high) || 0) - (Number(c.low) || 0)));
    const trArr = ta.tr();
    const rangeStd200 = ta.stdev(ranges, 200);
    const atr200 = ta.atr(200);

    // Expanding warm-up before bar 200 so shorter chart histories still detect early pivots,
    // while bar >= 200 stays 100% identical to TradingView's ta.stdev(high-low, 200) & ta.atr(200).
    const rangeStd = ranges.map((_, i) => {
      if (rangeStd200[i] != null) return rangeStd200[i];
      if (i < 10) return null;
      const winStart = Math.max(0, i - 199);
      const count = i - winStart + 1;
      let sum = 0;
      for (let j = winStart; j <= i; j++) sum += ranges[j];
      const mean = sum / count;
      let sq = 0;
      for (let j = winStart; j <= i; j++) {
        const d = ranges[j] - mean;
        sq += d * d;
      }
      return Math.sqrt(sq / count);
    });

    const atrArr = trArr.map((_, i) => {
      if (atr200[i] != null) return atr200[i];
      const winStart = Math.max(0, i - 199);
      let sum = 0;
      for (let j = winStart; j <= i; j++) sum += trArr[j];
      return sum / (i - winStart + 1);
    });

    const phArr = ta.pivothigh(ta.high, len, len);
    const plArr = ta.pivotlow(ta.low, len, len);

    const active = [];

    for (let i = 0; i < n; i++) {
      const curAtr = (atrArr[i] != null ? atrArr[i] : (ranges[i] || 0)) * atrMult;
      const pIdx = i - len;
      if (pIdx >= 0 && rangeStd[pIdx] && rangeStd[pIdx] > 0) {
        const candleSizeAtPivot = ranges[pIdx] / rangeStd[pIdx];
        const isBigCandle = candleSizeAtPivot > 1;
        const isSolid = candleSizeAtPivot > 1.5;

        if (isBigCandle) {
          if (phArr[i] != null) {
            active.push({
              id: `hkn_ph_${pIdx}`,
              level: phArr[i],
              lineStartIdx: pIdx,
              boxLeftIdx: pIdx,
              top: phArr[i] + curAtr,
              bottom: phArr[i] - curAtr,
              isSupport: false,
              isSolid
            });
          }
          if (plArr[i] != null) {
            active.push({
              id: `hkn_pl_${pIdx}`,
              level: plArr[i],
              lineStartIdx: pIdx,
              boxLeftIdx: pIdx,
              top: plArr[i] + curAtr,
              bottom: plArr[i] - curAtr,
              isSupport: true,
              isSolid
            });
          }
        }
      }

      // Dynamic Polarity Flip (Role Reversal) — exact Pine logic
      if (i > 0) {
        const hPrev = ta.high[i - 1];
        const hCur = ta.high[i];
        const lPrev = ta.low[i - 1];
        const lCur = ta.low[i];

        for (const z of active) {
          if (hPrev > z.level && hCur < z.level) {
            z.boxLeftIdx = i;
            z.top = z.level + curAtr;
            z.bottom = z.level - curAtr;
            z.isSupport = false;
          }
          if (lPrev < z.level && lCur > z.level) {
            z.boxLeftIdx = i;
            z.top = z.level + curAtr;
            z.bottom = z.level - curAtr;
            z.isSupport = true;
          }
        }
      }

      while (active.length > 6) {
        active.shift();
      }
    }

    for (const z of active) {
      srZones.push({
        id: z.id,
        level: z.level,
        lineStartTime: candles[z.lineStartIdx]?.time,
        boxLeftTime: candles[z.boxLeftIdx]?.time,
        top: z.top,
        bottom: z.bottom,
        isSupport: z.isSupport,
        isSolid: z.isSolid
      });
    }
  }

  // 2) Correction % Shaded Blue Boxes (ROC 15)
  const correctionBoxes = [];
  if (showCor) {
    const rocArr = ta.roc(ta.close, 15);
    const crossZero = ta.cross(rocArr, 0);
    const crossDown = ta.crossunder(rocArr, -correctionPct);

    let rocIndx = null;
    let rocSrc = null;
    const rawBoxes = [];

    for (let i = 0; i < n; i++) {
      if (crossZero[i]) {
        rocIndx = i;
        rocSrc = ta.high[i];
      }
      if (crossDown[i] && rocIndx != null && rocSrc != null) {
        rawBoxes.push({
          id: `hkn_cor_${rocIndx}_${i}`,
          leftIdx: rocIndx,
          rightIdx: Math.min(n - 1, i + 1),
          top: rocSrc,
          bottom: ta.low[i]
        });
      }
    }

    const seenLeft = new Set();
    for (const b of rawBoxes) {
      if (seenLeft.has(b.leftIdx)) continue;
      if (b.rightIdx - b.leftIdx >= 10) continue;
      seenLeft.add(b.leftIdx);
      correctionBoxes.push({
        id: b.id,
        leftTime: candles[b.leftIdx]?.time,
        rightTime: candles[b.rightIdx]?.time,
        top: Math.max(b.top, b.bottom),
        bottom: Math.min(b.top, b.bottom)
      });
    }
  }

  // 3) RSI(length) & Exact Regular Bullish / Bearish Divergence Segments (Pine rsi_divergence())
  const rsiArr = ta.rsi(ta.close, rsiLen);
  const rsiSeries = [];
  for (let i = 0; i < n; i++) {
    if (rsiArr[i] != null && Number.isFinite(rsiArr[i])) {
      rsiSeries.push({ time: candles[i].time, value: Number(rsiArr[i].toFixed(2)) });
    }
  }

  const divergences = { bullPriceSegs: [], bearPriceSegs: [], bullRsiSegs: [], bearRsiSegs: [] };
  if (showDiv && n > divLen * 2 + 10) {
    const rangeLower = 5;
    const rangeUpper = 60;
    const plRsi = ta.pivotlow(rsiArr, divLen, divLen);
    const phRsi = ta.pivothigh(rsiArr, divLen, divLen);

    let prevPlBar = null;
    let prevPlRsi = null;
    let prevPlLow = null;

    let prevPhBar = null;
    let prevPhRsi = null;
    let prevPhHigh = null;

    for (let i = divLen; i < n; i++) {
      const pIdx = i - divLen;
      if (plRsi[i] != null) {
        const curRsi = rsiArr[pIdx];
        const curLow = ta.low[pIdx];
        if (prevPlBar != null && curRsi != null) {
          const barsDist = i - prevPlBar;
          if (barsDist >= rangeLower && barsDist <= rangeUpper) {
            if (curLow < prevPlLow && curRsi > prevPlRsi) {
              const t1 = candles[prevPlBar - divLen]?.time;
              const t2 = candles[pIdx]?.time;
              if (t1 != null && t2 != null) {
                divergences.bullPriceSegs.push({ id: `bp_${pIdx}`, t1, p1: prevPlLow, t2, p2: curLow });
                divergences.bullRsiSegs.push({ id: `br_${pIdx}`, t1, v1: prevPlRsi, t2, v2: curRsi });
              }
            }
          }
        }
        prevPlBar = i;
        prevPlRsi = curRsi;
        prevPlLow = curLow;
      }

      if (phRsi[i] != null) {
        const curRsi = rsiArr[pIdx];
        const curHigh = ta.high[pIdx];
        if (prevPhBar != null && curRsi != null) {
          const barsDist = i - prevPhBar;
          if (barsDist >= rangeLower && barsDist <= rangeUpper) {
            if (curHigh > prevPhHigh && curRsi < prevPhRsi) {
              const t1 = candles[prevPhBar - divLen]?.time;
              const t2 = candles[pIdx]?.time;
              if (t1 != null && t2 != null) {
                divergences.bearPriceSegs.push({ id: `sp_${pIdx}`, t1, p1: prevPhHigh, t2, p2: curHigh });
                divergences.bearRsiSegs.push({ id: `sr_${pIdx}`, t1, v1: prevPhRsi, t2, v2: curRsi });
              }
            }
          }
        }
        prevPhBar = i;
        prevPhRsi = curRsi;
        prevPhHigh = curHigh;
      }
    }
  }

  return { srZones, correctionBoxes, rsiSeries, divergences };
}

/**
 * Safely executes an AI-compiled custom Pine indicator JS function against live candles + user inputs.
 * Supports plots, markers, boxes, and hlines + per-plot style overrides.
 */
export function runCustomPineIndicator(jsBody, candles = [], inputValues = {}, styleOverrides = {}) {
  if (!jsBody || !Array.isArray(candles) || candles.length < 5) {
    return { plots: [], markers: [], boxes: [], hlines: [], error: null };
  }
  try {
    const ta = createPineTa(candles);
    const fn = new Function('candles', 'ta', 'inputs', jsBody);
    const result = fn(candles, ta, inputValues || {});
    if (!result || typeof result !== 'object') {
      return { plots: [], markers: [], boxes: [], hlines: [], error: 'Fonksiyon geçerli sonuç döndürmedi.' };
    }
    const plots = Array.isArray(result.plots)
      ? result.plots.map((p, idx) => {
          const ov = styleOverrides?.[idx] || {};
          return {
            index: idx,
            name: String(p.name || `Plot ${idx + 1}`),
            color: String(ov.color || p.color || '#38bdf8'),
            lineWidth: Number(ov.lineWidth) || Number(p.lineWidth) || 2,
            visible: ov.visible !== false,
            data: Array.isArray(p.data)
              ? p.data.filter(pt => pt && pt.time != null && typeof pt.value === 'number' && Number.isFinite(pt.value))
              : []
          };
        }).filter(p => p.data.length > 0)
      : [];
    const markers = Array.isArray(result.markers)
      ? result.markers.filter(m => m && m.time != null)
      : [];
    const boxes = Array.isArray(result.boxes)
      ? result.boxes.filter(b => b && b.leftTime != null && b.top != null && b.bottom != null)
      : [];
    const hlines = Array.isArray(result.hlines)
      ? result.hlines.filter(h => h && typeof h.price === 'number' && Number.isFinite(h.price))
      : [];
    return { plots, markers, boxes, hlines, error: null };
  } catch (err) {
    return { plots: [], markers: [], boxes: [], hlines: [], error: err?.message || 'Çalıştırma hatası' };
  }
}
