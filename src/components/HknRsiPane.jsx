import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createChart, LineSeries, LineStyle, CrosshairMode } from 'lightweight-charts';
import { Settings, EyeOff, X } from 'lucide-react';
import { DEFAULT_HKN_OPTIONS } from '../utils/pineEngine';

export default function HknRsiPane({
  mainChartRef,
  rsiSeries = [],
  divergences = { bullRsiSegs: [], bearRsiSegs: [] },
  hknOptions,
  isLight = false,
  height = 155,
  hoverTime = null,
  onOpenSettings,
  onHidePane,
  onCloseToolkit
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const [svgData, setSvgData] = useState({
    plotW: 0,
    yOB: null,
    yOS: null,
    obPaths: [],
    osPaths: [],
    bullLines: [],
    bearLines: []
  });

  const opts = { ...DEFAULT_HKN_OPTIONS, ...(hknOptions || {}) };
  const overb = Number(opts.overbought) || 70;
  const overs = Number(opts.oversold) || 30;
  const fgCol = isLight ? '#0f172a' : '#e2e8f0';

  const latestVal = rsiSeries.length > 0 ? rsiSeries[rsiSeries.length - 1].value : null;
  const activeVal = hoverTime != null
    ? (rsiSeries.find(p => p.time === hoverTime)?.value ?? latestVal)
    : latestVal;

  const recalcOverlay = useCallback(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const el = containerRef.current;
    if (!chart || !series || !el) return;

    const width = el.clientWidth || 0;
    const plotW = Math.max(0, width - 76);
    const ts = chart.timeScale();
    const yOB = series.priceToCoordinate(overb);
    const yOS = series.priceToCoordinate(overs);

    if (yOB == null || yOS == null || plotW <= 0) {
      setSvgData({ plotW, yOB: null, yOS: null, obPaths: [], osPaths: [], bullLines: [], bearLines: [] });
      return;
    }

    // Build closed polygon paths for RSI > overb (lime glow) and RSI < overs (red glow)
    const pts = [];
    for (let i = 0; i < rsiSeries.length; i++) {
      const p = rsiSeries[i];
      const x = ts.timeToCoordinate(p.time);
      const y = series.priceToCoordinate(p.value);
      if (x == null || y == null || isNaN(x) || isNaN(y)) continue;
      if (x < -40 || x > plotW + 40) continue;
      pts.push({ x, y, val: p.value });
    }

    const buildExceedPaths = (isAbove, threshold, yBase) => {
      const paths = [];
      let seg = [];
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i];
        const prev = i > 0 ? pts[i - 1] : null;
        const curIn = isAbove ? cur.val > threshold : cur.val < threshold;
        const prevIn = prev ? (isAbove ? prev.val > threshold : prev.val < threshold) : false;

        if (curIn) {
          if (!prevIn && prev && prev.val !== cur.val) {
            const frac = (threshold - prev.val) / (cur.val - prev.val);
            const ix = prev.x + frac * (cur.x - prev.x);
            seg.push({ x: ix, y: yBase });
          } else if (seg.length === 0) {
            seg.push({ x: cur.x, y: yBase });
          }
          seg.push({ x: cur.x, y: cur.y });
        } else if (prevIn && prev && prev.val !== cur.val) {
          const frac = (threshold - prev.val) / (cur.val - prev.val);
          const ix = prev.x + frac * (cur.x - prev.x);
          seg.push({ x: ix, y: yBase });
          if (seg.length >= 3) {
            const d = seg.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ') + ' Z';
            paths.push(d);
          }
          seg = [];
        }
      }
      if (seg.length >= 2) {
        seg.push({ x: seg[seg.length - 1].x, y: yBase });
        const d = seg.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ') + ' Z';
        paths.push(d);
      }
      return paths;
    };

    const obPaths = buildExceedPaths(true, overb, yOB);
    const osPaths = buildExceedPaths(false, overs, yOS);

    const projectSegs = (arr) => (arr || []).map(s => {
      const x1 = ts.timeToCoordinate(s.t1);
      const x2 = ts.timeToCoordinate(s.t2);
      const y1 = series.priceToCoordinate(s.v1);
      const y2 = series.priceToCoordinate(s.v2);
      if (x1 == null || x2 == null || y1 == null || y2 == null) return null;
      return { id: s.id, x1, y1, x2, y2 };
    }).filter(Boolean);

    setSvgData({
      plotW,
      yOB,
      yOS,
      obPaths,
      osPaths,
      bullLines: projectSegs(divergences?.bullRsiSegs),
      bearLines: projectSegs(divergences?.bearRsiSegs)
    });
  }, [rsiSeries, divergences, overb, overs]);

  // Create & sync Lightweight Charts instance
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth || 600,
      height,
      attributionLogo: false,
      layout: {
        attributionLogo: false,
        background: { type: 'solid', color: isLight ? '#f8fafc' : '#03050c' },
        textColor: '#64748b',
        fontSize: 10
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.02)' },
        horzLines: { color: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.03)' }
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isLight ? 'rgba(2, 132, 199, 0.45)' : 'rgba(0, 229, 255, 0.4)',
          width: 1,
          style: LineStyle.Dotted,
          labelVisible: false
        },
        horzLine: {
          color: isLight ? 'rgba(2, 132, 199, 0.35)' : 'rgba(0, 229, 255, 0.3)',
          width: 1,
          style: LineStyle.Dotted
        }
      },
      rightPriceScale: {
        borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.08)',
        minimumWidth: 76,
        scaleMargins: { top: 0.14, bottom: 0.08 },
        autoScale: true
      },
      timeScale: {
        visible: false,
        borderColor: 'transparent',
        rightOffset: 8,
        barSpacing: 9,
        minBarSpacing: 0.5
      }
    });

    const series = chart.addSeries(LineSeries, {
      color: fgCol,
      lineWidth: 1.6,
      priceLineVisible: false,
      lastValueVisible: true,
      title: '',
      autoscaleInfoProvider: (original) => {
        const res = typeof original === 'function' ? original() : null;
        const mn = res?.priceRange?.minValue ?? 25;
        const mx = res?.priceRange?.maxValue ?? 75;
        return {
          priceRange: {
            minValue: Math.min(18, Math.floor(mn - 3)),
            maxValue: Math.max(82, Math.ceil(mx + 3))
          }
        };
      }
    });

    series.createPriceLine({ price: overb, color: fgCol, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });
    series.createPriceLine({ price: 50, color: isLight ? 'rgba(15,23,42,0.3)' : 'rgba(226,232,240,0.35)', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
    series.createPriceLine({ price: overs, color: fgCol, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });

    chartRef.current = chart;
    seriesRef.current = series;

    if (rsiSeries.length > 0) {
      series.setData(rsiSeries);
    }

    // Sync timeScale from main chart
    let syncingFromMain = false;
    let syncingToMain = false;
    const mainChart = mainChartRef?.current;

    const applyMainRange = (range) => {
      if (!range || syncingToMain) return;
      syncingFromMain = true;
      try { chart.timeScale().setVisibleLogicalRange(range); } catch {}
      syncingFromMain = false;
      recalcOverlay();
    };

    if (mainChart) {
      try {
        const initRange = mainChart.timeScale().getVisibleLogicalRange();
        if (initRange) applyMainRange(initRange);
      } catch {}
      mainChart.timeScale().subscribeVisibleLogicalRangeChange(applyMainRange);
    }

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || syncingFromMain) return;
      syncingToMain = true;
      try { mainChartRef?.current?.timeScale().setVisibleLogicalRange(range); } catch {}
      syncingToMain = false;
      recalcOverlay();
    });

    const ro = new ResizeObserver((entries) => {
      const rect = entries?.[0]?.contentRect;
      if (rect && rect.width > 0) {
        chart.resize(Math.round(rect.width), height);
        recalcOverlay();
      }
    });
    ro.observe(el);

    const t = setTimeout(() => recalcOverlay(), 80);

    return () => {
      clearTimeout(t);
      ro.disconnect();
      if (mainChart) {
        try { mainChart.timeScale().unsubscribeVisibleLogicalRangeChange(applyMainRange); } catch {}
      }
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [isLight, height, overb, overs, fgCol, mainChartRef]);

  // Update RSI data dynamically without recreating chart
  useEffect(() => {
    if (seriesRef.current && Array.isArray(rsiSeries)) {
      try {
        seriesRef.current.setData(rsiSeries);
        const mainRange = mainChartRef?.current?.timeScale()?.getVisibleLogicalRange();
        if (mainRange && chartRef.current) {
          chartRef.current.timeScale().setVisibleLogicalRange(mainRange);
        }
      } catch {}
      requestAnimationFrame(() => recalcOverlay());
    }
  }, [rsiSeries, divergences, recalcOverlay, mainChartRef]);

  // Sync vertical crosshair from main chart hoverTime
  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    if (hoverTime == null) {
      try { chart.clearCrosshairPosition(); } catch {}
      return;
    }
    const pt = rsiSeries.find(p => p.time === hoverTime);
    if (pt) {
      try { chart.setCrosshairPosition(pt.value, hoverTime, series); } catch {}
    }
  }, [hoverTime, rsiSeries]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderTop: isLight ? '1px solid #cbd5e1' : '1px solid rgba(255,255,255,0.1)',
        background: isLight ? '#f8fafc' : '#03050c',
        overflow: 'hidden',
        flexShrink: 0
      }}
    >
      {/* TradingView-style Pane Header Legend with Individual ⚙️ Ayarlar */}
      <div
        style={{
          position: 'absolute',
          top: 4,
          left: 10,
          zIndex: 12,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '2px 7px',
          borderRadius: 5,
          background: isLight ? 'rgba(248,250,252,0.88)' : 'rgba(3,5,12,0.78)',
          border: isLight ? '1px solid rgba(15,23,42,0.08)' : '1px solid rgba(255,255,255,0.08)',
          fontSize: 10.5
        }}
      >
        <span style={{ fontWeight: 700, color: fgCol }}>Hkn Trading Toolkit</span>
        <span style={{ color: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}>
          {opts.srLen} {opts.rsiLen} {overs} {overb} {opts.correctionPct}
        </span>
        {activeVal != null && (
          <span
            style={{
              fontFamily: 'monospace',
              fontWeight: 700,
              color: activeVal > overb ? '#84cc16' : activeVal < overs ? '#ef4444' : fgCol
            }}
          >
            {activeVal.toFixed(2)}
          </span>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          title="Hkn Trading Toolkit Ayarları"
          style={{ background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
        >
          <Settings size={12} />
        </button>
        <button
          type="button"
          onClick={onHidePane}
          title="Sadece Alt RSI Panelini Gizle (S/R Bölgeleri Açık Kalır)"
          style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
        >
          <EyeOff size={12} />
        </button>
        <button
          type="button"
          onClick={onCloseToolkit}
          title="Hkn Trading Toolkit'i Kapat"
          style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
        >
          <X size={12} />
        </button>
      </div>

      {/* Lightweight Charts Canvas */}
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Exact Pine Gradient Fills (30-70 band, Lime > 70, Red < 30) & Divergence Lines */}
      <svg
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 6
        }}
      >
        <defs>
          <linearGradient id="hknObLimeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#84ff00" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#84ff00" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="hknOsRedGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff3b3b" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ff3b3b" stopOpacity="0.62" />
          </linearGradient>
        </defs>

        {/* Subtle 30-70 neutral shaded band: fill(h1, h2, color.new(m_col, 85)) */}
        {svgData.yOB != null && svgData.yOS != null && svgData.plotW > 0 && (
          <rect
            x={0}
            y={Math.min(svgData.yOB, svgData.yOS)}
            width={svgData.plotW}
            height={Math.abs(svgData.yOS - svgData.yOB)}
            fill={isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(226, 232, 240, 0.10)'}
          />
        )}

        {/* Overbought Lime Glow (> overb) */}
        {svgData.obPaths.map((d, i) => (
          <path key={`ob_${i}`} d={d} fill="url(#hknObLimeGrad)" />
        ))}

        {/* Oversold Red Glow (< overs) */}
        {svgData.osPaths.map((d, i) => (
          <path key={`os_${i}`} d={d} fill="url(#hknOsRedGrad)" />
        ))}

        {/* Regular Bullish Divergence (Cyan) */}
        {svgData.bullLines.map(l => (
          <line
            key={l.id}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={opts.bullDivCol || '#00e6d3'}
            strokeWidth={2}
          />
        ))}

        {/* Regular Bearish Divergence (Red) */}
        {svgData.bearLines.map(l => (
          <line
            key={l.id}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={opts.bearDivCol || '#ff5252'}
            strokeWidth={2}
          />
        ))}
      </svg>
    </div>
  );
}
