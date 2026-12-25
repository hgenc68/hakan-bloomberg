// H₂B Terminal Pine-Compatible Technical Analysis Runtime + Exact "Hkn Trading Toolkit" Engine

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
  const pivothigh = (src = high, left = 10, right = left) => {
    const out = new Array(src.length).fill(null);
    for (let i = left + right; i < src.length; i++) {
      const pIdx = i - right;
      const pVal = src[pIdx];
      if (pVal == null || isNaN(pVal)) continue;
      let isHigh = true;
      for (let j = pIdx - left; j <= pIdx + right; j++) {
        if (j === pIdx) continue;
        if (src[j] != null && src[j] >= pVal) { isHigh = false; break; }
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
        if (src[j] != null && src[j] <= pVal) { isLow = false; break; }
      }
      if (isLow) out[i] = pVal;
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
    highest, lowest, pivothigh, pivotlow,
    crossover, crossunder, cross, supertrend
  };
}

/**
 * Exact 1:1 implementation of "Hkn Trading Toolkit" Pine Script v6:
 * 1) Big-Candle Filtered Support & Resistance ATR Zones with Dynamic Polarity Flip (max 6 active)
 * 2) Optional ROC(15) Correction % Blue Shaded Boxes
 */
export function calcHknToolkit(candles = [], options = {}) {
  if (!Array.isArray(candles) || candles.length < 40) {
    return { srZones: [], correctionBoxes: [] };
  }

  const showSr = options.showSr !== false;
  const len = Math.max(5, Math.min(80, Number(options.srLen) || 30));
  const showCor = Boolean(options.showCor);
  const correctionPct = Math.max(1, Math.min(40, Number(options.correctionPct) || 5));

  const n = candles.length;
  const ta = createPineTa(candles);

  // 1) Support & Resistance ATR Zones with Polarity Flip
  const srZones = [];
  if (showSr) {
    const ranges = candles.map(c => Math.max(0, (Number(c.high) || 0) - (Number(c.low) || 0)));
    const trArr = ta.tr();
    const rangeStd200 = ta.stdev(ranges, 200);
    const atr200 = ta.atr(200);

    // Expanding warm-up before bar 200 so shorter chart histories (e.g. 1Y daily / weekly) still detect early pivots,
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

    const active = []; // { id, level, startIdx, boxLeftIdx, top, bottom, isSupport, isSolid }

    for (let i = 0; i < n; i++) {
      const curAtr = (atrArr[i] != null ? atrArr[i] : (ranges[i] || 0)) * 0.3;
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
            z.isSupport = false; // flipped to resistance
          }
          if (lPrev < z.level && lCur > z.level) {
            z.boxLeftIdx = i;
            z.top = z.level + curAtr;
            z.bottom = z.level - curAtr;
            z.isSupport = true; // flipped to support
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

    // Deduplicate same-origin & remove overly wide (>= 10 bars) just like Pine script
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

  return { srZones, correctionBoxes };
}

/**
 * Safely executes an AI-compiled custom Pine indicator JS function against live candles.
 * Expected return: { plots: [{ name, color, lineWidth, data: [{ time, value }] }], markers: [...] }
 */
export function runCustomPineIndicator(jsBody, candles = []) {
  if (!jsBody || !Array.isArray(candles) || candles.length < 5) {
    return { plots: [], markers: [], error: null };
  }
  try {
    const ta = createPineTa(candles);
    const fn = new Function('candles', 'ta', jsBody);
    const result = fn(candles, ta);
    if (!result || typeof result !== 'object') {
      return { plots: [], markers: [], error: 'Fonksiyon geçerli sonuç döndürmedi.' };
    }
    const plots = Array.isArray(result.plots)
      ? result.plots.map((p, idx) => ({
          name: String(p.name || `Plot ${idx + 1}`),
          color: String(p.color || '#38bdf8'),
          lineWidth: Number(p.lineWidth) || 2,
          data: Array.isArray(p.data)
            ? p.data.filter(pt => pt && pt.time != null && typeof pt.value === 'number' && Number.isFinite(pt.value))
            : []
        })).filter(p => p.data.length > 0)
      : [];
    const markers = Array.isArray(result.markers)
      ? result.markers.filter(m => m && m.time != null)
      : [];
    return { plots, markers, error: null };
  } catch (err) {
    return { plots: [], markers: [], error: err?.message || 'Çalıştırma hatası' };
  }
}
