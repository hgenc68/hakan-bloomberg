import React, { useState, useEffect, useMemo } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, registerables } from 'chart.js';
import { useApp } from '../context/AppContext';
import {
  Maximize2,
  X,
  RefreshCw,
  Table,
  BarChart3,
  Calendar,
  Building2
} from 'lucide-react';

ChartJS.register(...registerables);

function formatCompactMoney(val, sym = '$') {
  if (val == null || isNaN(val)) return '—';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${sym}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(1)}M`;
  return `${sign}${sym}${abs.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
}

function formatShares(val) {
  if (val == null || isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
  return val.toLocaleString('tr-TR', { maximumFractionDigits: 0 });
}

function calcYoY(series, periodMode) {
  if (!Array.isArray(series) || series.length < 2) return null;
  const offset = periodMode === 'quarterly' ? 4 : 1;
  let lastIdx = series.length - 1;
  while (lastIdx >= 0 && series[lastIdx] == null) lastIdx--;
  const prevIdx = lastIdx - offset;
  if (lastIdx < 0 || prevIdx < 0) return null;
  const cur = series[lastIdx];
  const prev = series[prevIdx];
  if (cur == null || prev == null || Math.abs(prev) < 1e-6) return null;
  return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1));
}

function calcPointDiffYoY(series, periodMode) {
  if (!Array.isArray(series) || series.length < 2) return null;
  const offset = periodMode === 'quarterly' ? 4 : 1;
  let lastIdx = series.length - 1;
  while (lastIdx >= 0 && series[lastIdx] == null) lastIdx--;
  const prevIdx = lastIdx - offset;
  if (lastIdx < 0 || prevIdx < 0) return null;
  const cur = series[lastIdx];
  const prev = series[prevIdx];
  if (cur == null || prev == null) return null;
  return Number((cur - prev).toFixed(2));
}

function getLatestNonNull(series) {
  if (!Array.isArray(series)) return null;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i] != null && !isNaN(series[i])) return series[i];
  }
  return null;
}

export default function FundamentalsWall({ ticker }) {
  const { theme } = useApp();
  const isLight = theme === 'light';

  const [periodMode, setPeriodMode] = useState('quarterly'); // 'quarterly' | 'annual'
  const [viewMode, setViewMode] = useState('charts'); // 'charts' | 'table'
  const [wallData, setWallData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedChartId, setExpandedChartId] = useState(null);

  const loadWall = async (sym) => {
    if (!sym) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`/api/market?type=fundamentals_wall&symbol=${encodeURIComponent(sym)}`);
      if (!resp.ok) throw new Error('Bilanço verileri alınamadı');
      const json = await resp.json();
      if (json?.status === 'success' && json.data) {
        setWallData(json.data);
      } else {
        throw new Error(json?.message || 'Veri bulunamadı');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWall(ticker);
  }, [ticker]);

  const sym = wallData?.currency === 'TRY' ? '₺' : '$';
  const rows = useMemo(() => {
    if (!wallData) return [];
    const list = periodMode === 'quarterly' ? wallData.quarterly : wallData.annual;
    if (Array.isArray(list) && list.length > 0) return list;
    return periodMode === 'quarterly' ? (wallData.annual || []) : (wallData.quarterly || []);
  }, [wallData, periodMode]);

  const labels = useMemo(() => rows.map(r => r.label), [rows]);

  // Determine money unit scaling (Billions vs Millions) based on peak Revenue
  const moneyScale = useMemo(() => {
    const maxRev = Math.max(...rows.map(r => Math.abs(r.revenue || 0)), 0);
    if (maxRev >= 1e9) return { div: 1e9, suffix: 'B', unitLabel: `${wallData?.currency === 'TRY' ? 'Milyar TL' : 'Billions of USD'}` };
    return { div: 1e6, suffix: 'M', unitLabel: `${wallData?.currency === 'TRY' ? 'Milyon TL' : 'Millions of USD'}` };
  }, [rows, wallData?.currency]);

  // Build all 12 Chart Cards dynamically
  const chartCards = useMemo(() => {
    if (!rows || rows.length === 0) return [];

    const scaleArr = (arr, div = moneyScale.div) =>
      arr.map(v => (v != null && !isNaN(v) ? Number((v / div).toFixed(2)) : null));

    const revRaw = rows.map(r => r.revenue);
    const epsRaw = rows.map(r => r.eps);
    const gmRaw = rows.map(r => r.grossMarginPct);
    const omRaw = rows.map(r => r.operatingMarginPct);
    const ocfRaw = rows.map(r => r.ocf);
    const fcfRaw = rows.map(r => r.fcf);
    const revInvRaw = rows.map(r => r.revToInventory);
    const roicRaw = rows.map(r => r.roicPct);
    const netRaw = rows.map(r => r.netIncome);
    const cashRaw = rows.map(r => r.cash);
    const debtRaw = rows.map(r => r.debt);
    const sgaRaw = rows.map(r => r.sga);
    const rndRaw = rows.map(r => r.rnd);
    const sharesRaw = rows.map(r => r.shares);

    const pePoints = wallData?.peSeries || [];
    const latestPe = pePoints.length > 0 ? pePoints[pePoints.length - 1].pe : null;

    const latestOpEx = (getLatestNonNull(sgaRaw) || 0) + (getLatestNonNull(rndRaw) || 0);

    return [
      // 🥇 TIER 1 (#1 - #4): HAYATİ ÇEKİRDEK — Nakit, Büyüme, Fiyatlama Gücü, Sermaye Kalitesi
      {
        id: 'cash_flow',
        rank: 1,
        tier: 1,
        title: 'Cash Flow (OCF & FCF)',
        headline: `FCF: ${formatCompactMoney(getLatestNonNull(fcfRaw), sym)}`,
        badge: calcYoY(fcfRaw, periodMode),
        badgeSuffix: '% YoY',
        subtitle: `Gerçek nakit makinesi mi? • ${moneyScale.unitLabel}`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'Operasyonel Nakit', data: scaleArr(ocfRaw), backgroundColor: '#3b82f6', borderRadius: 2 },
          { label: 'Serbest Nakit (FCF)', data: scaleArr(fcfRaw), backgroundColor: '#06b6d4', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}${moneyScale.suffix}`
      },
      {
        id: 'revenue',
        rank: 2,
        tier: 1,
        title: 'Revenue (Hasılat / Ciro)',
        headline: formatCompactMoney(getLatestNonNull(revRaw), sym),
        badge: calcYoY(revRaw, periodMode),
        badgeSuffix: '% YoY',
        subtitle: `Büyümenin ana yakıtı • ${moneyScale.unitLabel}`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'Hasılat', data: scaleArr(revRaw), backgroundColor: '#3b82f6', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}${moneyScale.suffix}`
      },
      {
        id: 'gross_margin',
        rank: 3,
        tier: 1,
        title: 'Gross Margin (Brüt Marj)',
        headline: getLatestNonNull(gmRaw) != null ? `%${Number(getLatestNonNull(gmRaw)).toFixed(2)}` : '—',
        badge: calcPointDiffYoY(gmRaw, periodMode),
        badgeSuffix: 'p YoY',
        subtitle: 'Fiyatlama gücü & Moat (Yükseliş = Güçlü dönüş)',
        type: 'bar',
        labels,
        datasets: [
          { label: 'Brüt Marj', data: gmRaw, backgroundColor: '#22c55e', borderRadius: 2 }
        ],
        yFormat: (v) => `%${v}`
      },
      {
        id: 'roic',
        rank: 4,
        tier: 1,
        title: 'ROIC (Sermaye Getirisi)',
        headline: getLatestNonNull(roicRaw) != null ? `%${Number(getLatestNonNull(roicRaw)).toFixed(2)}` : '—',
        badge: calcPointDiffYoY(roicRaw, periodMode),
        badgeSuffix: 'p YoY',
        subtitle: 'Şirket sermayeyi ne kadar verimli katlıyor? (%15+ Yıldız)',
        type: 'bar',
        labels,
        datasets: [
          { label: 'ROIC (Pre-Tax)', data: roicRaw, backgroundColor: '#84cc16', borderRadius: 2 }
        ],
        yFormat: (v) => `%${v}`
      },

      // 🥈 TIER 2 (#5 - #8): BİLANÇO SAĞLIĞI, KÂRLILIK & DEĞERLEME
      {
        id: 'cash_debt',
        rank: 5,
        tier: 2,
        title: 'Cash & Debt (Nakit vs Borç)',
        headline: `Nakit: ${formatCompactMoney(getLatestNonNull(cashRaw), sym)}`,
        badge: null,
        extraTag: `Borç: ${formatCompactMoney(getLatestNonNull(debtRaw), sym)}`,
        subtitle: `Bilanço zırhı (Nakit > Borç = 1. Halka Kale) • ${moneyScale.unitLabel}`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'Nakit & Benzeri', data: scaleArr(cashRaw), backgroundColor: '#22c55e', borderRadius: 2 },
          { label: 'Toplam Borç', data: scaleArr(debtRaw), backgroundColor: '#ec4899', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}${moneyScale.suffix}`
      },
      {
        id: 'eps',
        rank: 6,
        tier: 2,
        title: 'Earnings per Share (EPS)',
        headline: getLatestNonNull(epsRaw) != null ? `${sym}${Number(getLatestNonNull(epsRaw)).toFixed(2)}` : '—',
        badge: calcYoY(epsRaw, periodMode),
        badgeSuffix: '% YoY',
        subtitle: `Hisse fiyatını uzun vadede sürükleyen ana motor (${wallData?.currency || 'USD'})`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'Diluted EPS', data: epsRaw, backgroundColor: '#a855f7', borderRadius: 2 }
        ],
        yFormat: (v) => `${sym}${v}`
      },
      {
        id: 'operating_margin',
        rank: 7,
        tier: 2,
        title: 'Operating Margin (Faaliyet)',
        headline: getLatestNonNull(omRaw) != null ? `%${Number(getLatestNonNull(omRaw)).toFixed(2)}` : '—',
        badge: calcPointDiffYoY(omRaw, periodMode),
        badgeSuffix: 'p YoY',
        subtitle: 'Gider kontrolü & ölçek ekonomisi (%)',
        type: 'bar',
        labels,
        datasets: [
          { label: 'Faaliyet Marjı', data: omRaw, backgroundColor: '#818cf8', borderRadius: 2 }
        ],
        yFormat: (v) => `%${v}`
      },
      {
        id: 'pe_ratio',
        rank: 8,
        tier: 2,
        title: 'P/E Ratio (Tarihsel F/K)',
        headline: latestPe != null ? `${Number(latestPe).toFixed(2)}x` : '—',
        badge: null,
        subtitle: 'Kendi 5Y tarihine göre ucuz mu, pahalı mı? (TTM x)',
        type: 'line',
        labels: pePoints.map(p => p.label),
        datasets: [
          {
            label: 'F/K (P/E)',
            data: pePoints.map(p => p.pe),
            borderColor: '#f97316',
            backgroundColor: 'rgba(249, 115, 22, 0.12)',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.15,
            fill: false
          }
        ],
        yFormat: (v) => `${v}x`
      },

      // 🥉 TIER 3 (#9 - #12): DERİNLİK, VERİMLİLİK & HİSSEDAR DOSTLUĞU
      {
        id: 'net_income',
        rank: 9,
        tier: 3,
        title: 'Net Income (Net Kâr)',
        headline: formatCompactMoney(getLatestNonNull(netRaw), sym),
        badge: calcYoY(netRaw, periodMode),
        badgeSuffix: '% YoY',
        subtitle: `Vergi & faiz sonrası nihai dip toplam • ${moneyScale.unitLabel}`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'Net Kâr', data: scaleArr(netRaw), backgroundColor: '#eab308', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}${moneyScale.suffix}`
      },
      {
        id: 'shares',
        rank: 10,
        tier: 3,
        title: 'Dolaşımdaki Lot (Geri Alım)',
        headline: formatShares(getLatestNonNull(sharesRaw)),
        badge: calcYoY(sharesRaw, periodMode),
        badgeSuffix: '% YoY',
        invertBadgeColor: true, // fewer shares = buyback = positive (green)!
        extraTag: wallData?.instOwnershipPct != null ? `Kurumsal: %${wallData.instOwnershipPct}` : null,
        subtitle: 'Düşüş = Hissedar dostu geri alım • Artış = Seyrelme',
        type: 'bar',
        labels,
        datasets: [
          { label: 'Dolaşımdaki Hisse (M)', data: scaleArr(sharesRaw, 1e6), backgroundColor: '#14b8a6', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}M`
      },
      {
        id: 'rev_inventory',
        rank: 11,
        tier: 3,
        title: 'Revenue / Inventory (Stok Devri)',
        headline: getLatestNonNull(revInvRaw) != null ? `${Number(getLatestNonNull(revInvRaw)).toFixed(2)}x` : '—',
        badge: calcYoY(revInvRaw, periodMode),
        badgeSuffix: '% YoY',
        subtitle: 'Çip/sanayide talep hızı (Yükseliş = Stoklar hızla eriyor)',
        type: 'bar',
        labels,
        datasets: [
          { label: 'Satış / Stok', data: revInvRaw, backgroundColor: '#ef4444', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}x`
      },
      {
        id: 'opex',
        rank: 12,
        tier: 3,
        title: 'Operating Expenses (SG&A vs R&D)',
        headline: latestOpEx > 0 ? formatCompactMoney(latestOpEx, sym) : '—',
        badge: null,
        subtitle: `Geleceğe Ar-Ge (R&D) mi, genel gider mi? • ${moneyScale.unitLabel}`,
        type: 'bar',
        labels,
        datasets: [
          { label: 'SG&A (Genel/Satış)', data: scaleArr(sgaRaw), backgroundColor: '#3b82f6', borderRadius: 2 },
          { label: 'R&D (Ar-Ge)', data: scaleArr(rndRaw), backgroundColor: '#ef4444', borderRadius: 2 }
        ],
        yFormat: (v) => `${v}${moneyScale.suffix}`
      }
    ];
  }, [rows, labels, sym, moneyScale, periodMode, wallData]);

  const buildChartOptions = (card, isExpanded = false) => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: card.datasets.length > 1 || isExpanded,
        position: 'top',
        labels: {
          color: isLight ? '#334155' : '#94a3b8',
          boxWidth: 8,
          boxHeight: 8,
          padding: 8,
          font: { size: isExpanded ? 11 : 9, weight: '700' }
        }
      },
      tooltip: {
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(11, 15, 25, 0.96)',
        titleColor: isLight ? '#0f172a' : '#f8fafc',
        bodyColor: isLight ? '#334155' : '#cbd5e1',
        borderColor: isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)',
        borderWidth: 1,
        padding: 8,
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y != null ? card.yFormat(ctx.parsed.y) : '—'}`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: isLight ? '#475569' : '#64748b',
          font: { size: isExpanded ? 10 : 8, family: 'monospace' },
          maxRotation: 45,
          minRotation: 35,
          autoSkip: true,
          maxTicksLimit: isExpanded ? 16 : 7
        }
      },
      y: {
        position: 'right',
        grid: { color: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.05)' },
        ticks: {
          color: isLight ? '#475569' : '#64748b',
          font: { size: isExpanded ? 10.5 : 8.5, family: 'monospace' },
          maxTicksLimit: isExpanded ? 8 : 5,
          callback: (v) => card.yFormat(v)
        }
      }
    }
  });

  const expandedCard = chartCards.find(c => c.id === expandedChartId) || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Toolbar (Matching Screenshot Header: Company Title + Source Badge + Charts/Table & Quarterly/Annual) */}
      <div
        className="card"
        style={{
          padding: '12px 16px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: 'rgba(59, 130, 246, 0.14)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#3b82f6'
          }}>
            <Building2 size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: 15, fontWeight: 900, color: 'var(--text-bright)' }}>
                {wallData?.symbol || ticker}
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                {wallData?.companyName || ''}
              </span>
              {wallData?.source && (
                <span className="nav-badge emerald" style={{ fontSize: 9, padding: '2px 7px' }}>
                  ✓ {wallData.source} ({rows.length} {periodMode === 'quarterly' ? 'Çeyrek' : 'Yıl'})
                </span>
              )}
              {wallData?.instOwnershipPct != null && (
                <span className="nav-badge cyan" style={{ fontSize: 9, padding: '2px 7px' }}>
                  🏛️ Kurumsal Sahiplik: %{wallData.instOwnershipPct}
                </span>
              )}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
              12&apos;li Kurumsal Temel Analiz Duvarı — Ciro, Marj, Nakit, Stok Devri, ROIC, F/K ve Geri Alım Röntgeni
            </div>
          </div>
        </div>

        {/* Right Controls: Charts/Table + Quarterly/Annual + Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="btn-group">
            <button
              type="button"
              className={`btn-toggle ${viewMode === 'charts' ? 'active' : ''}`}
              onClick={() => setViewMode('charts')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5 }}
            >
              <BarChart3 size={12} />
              <span>Grafikler</span>
            </button>
            <button
              type="button"
              className={`btn-toggle ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5 }}
            >
              <Table size={12} />
              <span>Tablo</span>
            </button>
          </div>

          <div className="btn-group">
            <button
              type="button"
              className={`btn-toggle ${periodMode === 'quarterly' ? 'active' : ''}`}
              onClick={() => setPeriodMode('quarterly')}
              style={{ fontSize: 10.5 }}
            >
              Çeyreklik
            </button>
            <button
              type="button"
              className={`btn-toggle ${periodMode === 'annual' ? 'active' : ''}`}
              onClick={() => setPeriodMode('annual')}
              style={{ fontSize: 10.5 }}
            >
              Yıllık
            </button>
          </div>

          <button
            type="button"
            className="chip-btn"
            onClick={() => loadWall(ticker)}
            disabled={loading}
            style={{ padding: '5px 9px', fontSize: 10.5 }}
          >
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Loading / Error State */}
      {loading ? (
        <div
          className="card"
          style={{
            padding: '50px 20px',
            textAlign: 'center',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            color: 'var(--text-muted)'
          }}
        >
          <div className="loading-spinner" style={{ margin: '0 auto 12px auto' }} />
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--cyan)' }}>
            {ticker} için SEC EDGAR XBRL & Yahoo Finance 12&apos;li Bilanço Serileri Çekiliyor...
          </div>
        </div>
      ) : error || rows.length === 0 ? (
        <div
          className="card"
          style={{
            padding: '36px 20px',
            textAlign: 'center',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            color: 'var(--text-muted)',
            fontSize: 12
          }}
        >
          ⚠️ {error || `${ticker} için yeterli çeyreklik bilanço geçmişi bulunamadı (ETF/Kripto varlıklarda şirket bilançosu yer almaz).`}
        </div>
      ) : viewMode === 'charts' ? (
        /* 4 x 3 = 12-CHART INSTITUTIONAL FUNDAMENTALS GRID (PRIORITY ORDERED #1 -> #12) */
        <>
          {/* Priority Reading Guide Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '7px 12px',
              borderRadius: 6,
              background: 'var(--bg-card-hover)',
              border: '1px solid var(--border)',
              fontSize: 10.5
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, color: 'var(--text-bright)' }}>Okuma Önceliği:</span>
              <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                🥇 #1–#4 Hayati Çekirdek <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>(Nakit, Ciro, Brüt Marj, ROIC)</span>
              </span>
              <span style={{ color: 'var(--cyan)', fontWeight: 700 }}>
                🥈 #5–#8 Sağlık & Değerleme <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>(Nakit/Borç, EPS, Faaliyet Marjı, F/K)</span>
              </span>
              <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>
                🥉 #9–#12 Derinlik & Teyit <span style={{ fontWeight: 500 }}>(Net Kâr, Geri Alım, Stok, Ar-Ge)</span>
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: 12
            }}
          >
            {chartCards.map(card => {
              const hasData = card.datasets.some(ds => Array.isArray(ds.data) && ds.data.some(v => v != null));
              const isBadgeGood = card.badge != null
                ? (card.invertBadgeColor ? card.badge <= 0 : card.badge >= 0)
                : true;
              const tierStyle = card.tier === 1
                ? { bg: 'rgba(16, 185, 129, 0.14)', color: 'var(--emerald)', border: 'rgba(16, 185, 129, 0.35)' }
                : card.tier === 2
                  ? { bg: 'rgba(2, 132, 199, 0.14)', color: 'var(--cyan)', border: 'rgba(2, 132, 199, 0.35)' }
                  : { bg: 'var(--bg-card-hover)', color: 'var(--text-muted)', border: 'var(--border)' };

              return (
                <div
                  key={card.id}
                  className="card"
                  style={{
                    padding: '12px 14px',
                    background: 'var(--bg-card)',
                    border: `1px solid ${card.tier === 1 ? 'rgba(16, 185, 129, 0.28)' : 'var(--border)'}`,
                    borderRadius: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    height: 248
                  }}
                >
                  {/* Card Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6, marginBottom: 6 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <span
                          className="mono"
                          style={{
                            fontSize: 9.5,
                            fontWeight: 900,
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: tierStyle.bg,
                            color: tierStyle.color,
                            border: `1px solid ${tierStyle.border}`,
                            lineHeight: 1.3
                          }}
                        >
                          #{card.rank}
                        </span>
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-bright)' }}>
                          {card.title}
                        </span>
                        <span className="mono" style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--cyan)' }}>
                          {card.headline}
                        </span>
                        {card.badge != null && (
                          <span
                            className="mono"
                            style={{
                              fontSize: 9.5,
                              fontWeight: 800,
                              color: isBadgeGood ? 'var(--emerald)' : 'var(--red)'
                            }}
                          >
                            {card.badge >= 0 ? '+' : ''}{card.badge}{card.badgeSuffix}
                          </span>
                        )}
                        {card.extraTag && (
                          <span className="mono" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                            • {card.extraTag}
                          </span>
                        )}
                      </div>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 1 }}>
                      {card.subtitle}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedChartId(card.id)}
                    title="Grafiği büyüt"
                    style={{
                      padding: 4,
                      borderRadius: 4,
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-card-hover)',
                      flexShrink: 0
                    }}
                  >
                    <Maximize2 size={11} />
                  </button>
                </div>

                {/* Chart Canvas */}
                <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
                  {!hasData ? (
                    <div style={{
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10.5,
                      color: 'var(--text-muted)',
                      textAlign: 'center'
                    }}>
                      Bu metrik şirket bilançosunda raporlanmıyor
                    </div>
                  ) : card.type === 'line' ? (
                    <Line
                      key={`${card.id}-${theme}-${periodMode}`}
                      data={{ labels: card.labels, datasets: card.datasets }}
                      options={buildChartOptions(card, false)}
                    />
                  ) : (
                    <Bar
                      key={`${card.id}-${theme}-${periodMode}`}
                      data={{ labels: card.labels, datasets: card.datasets }}
                      options={buildChartOptions(card, false)}
                    />
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </>
      ) : (
        /* INSTITUTIONAL TABULAR VIEW */
        <div
          className="card"
          style={{
            padding: 16,
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            overflowX: 'auto'
          }}
        >
          <table className="terminal-table" style={{ width: '100%', fontSize: 11 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', position: 'sticky', left: 0, zIndex: 2 }}>METRİK ({periodMode === 'quarterly' ? 'ÇEYREKLİK' : 'YILLIK'})</th>
                {rows.map(r => (
                  <th key={r.key} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: `Hasılat (Revenue)`, fn: r => formatCompactMoney(r.revenue, sym) },
                { label: `Brüt Kâr Marjı (%)`, fn: r => r.grossMarginPct != null ? `%${r.grossMarginPct.toFixed(1)}` : '—' },
                { label: `Faaliyet Marjı (%)`, fn: r => r.operatingMarginPct != null ? `%${r.operatingMarginPct.toFixed(1)}` : '—' },
                { label: `Net Kâr (Net Income)`, fn: r => formatCompactMoney(r.netIncome, sym) },
                { label: `Hisse Başı Kâr (EPS)`, fn: r => r.eps != null ? `${sym}${r.eps.toFixed(2)}` : '—' },
                { label: `Operasyonel Nakit (OCF)`, fn: r => formatCompactMoney(r.ocf, sym) },
                { label: `Serbest Nakit Akışı (FCF)`, fn: r => formatCompactMoney(r.fcf, sym) },
                { label: `Nakit & Benzeri`, fn: r => formatCompactMoney(r.cash, sym) },
                { label: `Toplam Borç`, fn: r => formatCompactMoney(r.debt, sym) },
                { label: `Satış / Stok Devri (x)`, fn: r => r.revToInventory != null ? `${r.revToInventory.toFixed(2)}x` : '—' },
                { label: `ROIC (Vergi Öncesi %)`, fn: r => r.roicPct != null ? `%${r.roicPct.toFixed(1)}` : '—' },
                { label: `Ar-Ge (R&D)`, fn: r => formatCompactMoney(r.rnd, sym) },
                { label: `Genel & Satış Gid. (SG&A)`, fn: r => formatCompactMoney(r.sga, sym) },
                { label: `Dolaşımdaki Hisse`, fn: r => formatShares(r.shares) }
              ].map(metricRow => (
                <tr key={metricRow.label} className="table-row">
                  <td style={{ fontWeight: 800, color: 'var(--text-bright)', whiteSpace: 'nowrap', position: 'sticky', left: 0, background: 'var(--bg-card)' }}>
                    {metricRow.label}
                  </td>
                  {rows.map(r => (
                    <td key={r.key} className="mono" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: 'var(--text-main)' }}>
                      {metricRow.fn(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Fullscreen Expanded Chart Modal */}
      {expandedCard && (
        <div className="modal-overlay" onClick={() => setExpandedChartId(null)} style={{ zIndex: 1300 }}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 960,
              width: '94vw',
              height: '76vh',
              display: 'flex',
              flexDirection: 'column',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-bright)'
            }}
          >
            <div className="modal-header" style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: 'var(--text-bright)' }}>
                  {wallData?.symbol || ticker} — {expandedCard.title} ({expandedCard.headline})
                </h3>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  {expandedCard.subtitle} • {periodMode === 'quarterly' ? 'Çeyreklik' : 'Yıllık'} • {wallData?.source}
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => setExpandedChartId(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ flex: 1, padding: 20, minHeight: 0 }}>
              {expandedCard.type === 'line' ? (
                <Line
                  data={{ labels: expandedCard.labels, datasets: expandedCard.datasets }}
                  options={buildChartOptions(expandedCard, true)}
                />
              ) : (
                <Bar
                  data={{ labels: expandedCard.labels, datasets: expandedCard.datasets }}
                  options={buildChartOptions(expandedCard, true)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
