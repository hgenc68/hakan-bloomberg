import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { db } from '../firebase';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Newspaper,
  Briefcase,
  Globe,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  Bell,
  Compass,
  ShieldCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  TrendingUp,
  TrendingDown,
  BookOpen,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  ExternalLink,
  Target,
  ArrowRight
} from 'lucide-react';

// --- Formatting Helpers ---
const getLocalISODate = (offsetDays = 0) => {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const formatTRDateShort = (isoDate) => {
  try {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      weekday: 'short'
    });
  } catch {
    return isoDate;
  }
};

const calculateDayDiff = (targetDateStr) => {
  if (!targetDateStr) return 999;
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = targetDateStr.split('-').map(Number);
  return Math.round((new Date(y, m - 1, d).getTime() - todayMid) / 86400000);
};

const fmtMoney = (val, curr = 'TRY', signed = false) => {
  const n = Number(val) || 0;
  const sym = curr === 'USD' ? '$' : '₺';
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '-' : '') : (n < 0 ? '-' : '');
  return `${sign}${sym}${Math.abs(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtMoneyCompact = (val, curr = 'TRY', signed = false) => {
  const n = Number(val) || 0;
  const sym = curr === 'USD' ? '$' : '₺';
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '-' : '') : (n < 0 ? '-' : '');
  const abs = Math.abs(n);
  const dec = abs >= 1000 ? 0 : 2;
  return `${sign}${sym}${abs.toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
};

const fmtPct = (val, signed = true) => {
  const n = Number(val) || 0;
  return `${signed && n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

const fmtPriceSmart = (val, decimals) => {
  const n = Number(val) || 0;
  if (n === 0) return '—';
  const d = decimals !== undefined ? decimals : (n >= 1000 ? 0 : n >= 10 ? 2 : 3);
  return n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
};

const shiftDateStr = (isoStr, delta) => {
  try {
    const [y, m, d] = isoStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  } catch {
    return isoStr;
  }
};

const BASELINE_CATALYSTS = [
  { id: 'c1', date: '2026-12-17', title: 'BoE & ECB Faiz Kararları', cat: 'MAKRO' },
  { id: 'c2', date: '2026-12-17', title: 'Micron (MU) Q1 FY27 Bilançosu (AMC)', cat: 'BİLANÇO' },
  { id: 'c3', date: '2026-12-18', title: 'BoJ (%1,50) + ABD Quadruple Witching', cat: 'KRİTİK' },
  { id: 'c4', date: '2026-12-24', title: 'ABD Noel Arifesi Erken Kapanış', cat: 'TATİL' },
  { id: 'c5', date: '2027-01-04', title: 'TÜİK Aralık 2026 Yıl Sonu TÜFE', cat: 'MAKRO TR' },
  { id: 'c6', date: '2027-01-13', title: 'ABD Aralık TÜFE (CPI)', cat: 'MAKRO ABD' },
  { id: 'c7', date: '2027-01-21', title: 'TCMB Ocak 2027 PPK Kararı', cat: 'MAKRO TR' },
  { id: 'c8', date: '2027-01-27', title: 'Fed FOMC Ocak Faiz Kararı', cat: 'MAKRO ABD' }
];

export default function MobileCompanionView({ onSwitchToDesktop }) {
  const {
    marketQuotes,
    usdtry,
    gramGoldPrice,
    lastMarketUpdate,
    isUpdatingMarket,
    fetchMarketData,
    portfolioSummary,
    evaluatedAlerts,
    currentCurrency,
    setCurrentCurrency,
    theme,
    setTheme,
    showToast
  } = useApp();

  const todayISO = getLocalISODate(0);
  const [mobileTab, setMobileTab] = useState('bulletin'); // 'bulletin' | 'portfolio' | 'market'
  const [holdingSort, setHoldingSort] = useState('val'); // 'val' | 'day' | 'pl'
  const [holdingFilter, setHoldingFilter] = useState('all'); // 'all' | 'stock' | 'crypto'

  // Live Firestore Compass (`daily_compass`)
  const [compassDate, setCompassDate] = useState(todayISO);
  const [compassMap, setCompassMap] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_daily_compass_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'daily_compass'),
      (snap) => {
        const next = {};
        snap.docs.forEach(d => {
          next[d.id] = { ...d.data(), id: d.id };
        });
        setCompassMap(prev => {
          const merged = { ...prev, ...next };
          try { localStorage.setItem('bloomberg_daily_compass_v1', JSON.stringify(merged)); } catch {}
          return merged;
        });
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Live Firestore Daily Journal (`daily_bulletins`)
  const [journalMap, setJournalMap] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_daily_journal_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [newAction, setNewAction] = useState('');
  const saveTimerRef = useRef(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'daily_bulletins'),
      (snap) => {
        const next = {};
        snap.docs.forEach(d => {
          next[d.id] = { ...d.data(), id: d.id };
        });
        setJournalMap(prev => {
          const merged = { ...prev, ...next };
          try { localStorage.setItem('bloomberg_daily_journal_v1', JSON.stringify(merged)); } catch {}
          return merged;
        });
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const todayJournal = journalMap[todayISO] || { date: todayISO, mood: 'calm', note: '', actions: [] };

  const updateTodayJournal = useCallback((patch, immediate = false) => {
    setJournalMap(prev => {
      const existing = prev[todayISO] || { date: todayISO, mood: 'calm', note: '', actions: [] };
      const updated = { ...existing, ...patch, date: todayISO, updatedAt: new Date().toISOString() };
      const next = { ...prev, [todayISO]: updated };
      try { localStorage.setItem('bloomberg_daily_journal_v1', JSON.stringify(next)); } catch {}

      const pushCloud = () => {
        setDoc(doc(db, 'daily_bulletins', todayISO), updated, { merge: true }).catch(() => {});
      };
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (immediate) pushCloud();
      else saveTimerRef.current = setTimeout(pushCloud, 700);
      return next;
    });
  }, [todayISO]);

  // Live News (compact strip on Market tab)
  const [newsList, setNewsList] = useState([]);
  useEffect(() => {
    fetch('/api/market?type=news')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.status === 'success' && Array.isArray(d.news)) {
          setNewsList(d.news.slice(0, 8));
        }
      })
      .catch(() => {});
  }, []);

  // Quotes helper
  const qOf = useCallback((...keys) => {
    for (const k of keys) {
      if (marketQuotes && marketQuotes[k] && Number(marketQuotes[k].price) > 0) return marketQuotes[k];
    }
    return { price: 0, changePct: 0 };
  }, [marketQuotes]);

  const marketSections = useMemo(() => {
    const bist100 = qOf('XU100.IS', 'XU100');
    const usdTryQ = qOf('USDTRY=X');
    const onsGold = qOf('GC=F');
    const silver = qOf('SI=F');
    const brent = qOf('BZ=F');
    const btc = qOf('BTC-USD', 'BTCUSDT');
    const spx = qOf('^GSPC', 'SPY');
    const ndx = qOf('^IXIC', 'QQQ');
    const us10y = qOf('^TNX');
    const dxy = qOf('DX-Y.NYB');
    const vix = qOf('^VIX');
    const nikkei = qOf('^N225');
    const kospi = qOf('^KS11');
    const hangSeng = qOf('^HSI');
    const taiex = qOf('^TWII');

    const effGram = Number(gramGoldPrice) || ((Number(onsGold.price) || 0) / 31.1035) * (Number(usdtry) || 49.3);
    const gramChg = (Number(onsGold.changePct) || 0) + (Number(usdTryQ.changePct) || 0);

    return {
      raw: { bist100, usdTryQ, effGram, gramChg, onsGold, brent, spx, ndx, us10y, dxy, vix },
      groups: [
        {
          id: 'tr',
          title: '🇹🇷 Türkiye & TL',
          items: [
            { name: 'BIST 100', price: fmtPriceSmart(bist100.price, 0), chg: Number(bist100.changePct) || 0 },
            { name: 'USD / TRY', price: `₺${fmtPriceSmart(usdtry || usdTryQ.price, 2)}`, chg: Number(usdTryQ.changePct) || 0 },
            { name: 'Gram Altın', price: `₺${fmtPriceSmart(effGram, 0)}`, chg: gramChg }
          ]
        },
        {
          id: 'us',
          title: '🇺🇸 ABD & Tahvil',
          items: [
            { name: 'S&P 500', price: fmtPriceSmart(spx.price, 0), chg: Number(spx.changePct) || 0 },
            { name: 'Nasdaq', price: fmtPriceSmart(ndx.price, 0), chg: Number(ndx.changePct) || 0 },
            { name: 'ABD 10Y', price: `%${fmtPriceSmart(us10y.price, 2)}`, chg: Number(us10y.changePct) || 0, invert: true },
            { name: 'DXY Endeks', price: fmtPriceSmart(dxy.price, 2), chg: Number(dxy.changePct) || 0, invert: true },
            { name: 'VIX Korku', price: fmtPriceSmart(vix.price, 2), chg: Number(vix.changePct) || 0, invert: true }
          ]
        },
        {
          id: 'asia',
          title: '🌏 Uzak Doğu',
          items: [
            { name: 'Nikkei 225', price: fmtPriceSmart(nikkei.price, 0), chg: Number(nikkei.changePct) || 0 },
            { name: 'KOSPI', price: fmtPriceSmart(kospi.price, 0), chg: Number(kospi.changePct) || 0 },
            { name: 'Hang Seng', price: fmtPriceSmart(hangSeng.price, 0), chg: Number(hangSeng.changePct) || 0 },
            { name: 'TAIEX', price: fmtPriceSmart(taiex.price, 0), chg: Number(taiex.changePct) || 0 }
          ]
        },
        {
          id: 'comm',
          title: '🪙 Emtia & Kripto',
          items: [
            { name: 'Ons Altın', price: `$${fmtPriceSmart(onsGold.price, 0)}`, chg: Number(onsGold.changePct) || 0 },
            { name: 'Gümüş', price: `$${fmtPriceSmart(silver.price, 2)}`, chg: Number(silver.changePct) || 0 },
            { name: 'Brent Petrol', price: `$${fmtPriceSmart(brent.price, 2)}`, chg: Number(brent.changePct) || 0 },
            { name: 'Bitcoin', price: `$${fmtPriceSmart(btc.price, 0)}`, chg: Number(btc.changePct) || 0 }
          ]
        }
      ]
    };
  }, [qOf, usdtry, gramGoldPrice]);

  // Regime badge
  const regime = useMemo(() => {
    const { vix, spx, ndx } = marketSections.raw;
    const v = Number(vix.price) || 16;
    const eq = ((Number(spx.changePct) || 0) + (Number(ndx.changePct) || 0)) / 2;
    if (v >= 22 || eq <= -1.2) return { label: 'SAVUNMA (RISK-OFF)', cls: 'risk' };
    if (v <= 17 && eq >= 0.25) return { label: 'RİSK İŞTAHI (RISK-ON)', cls: 'bull' };
    return { label: 'TEMKİNLİ DENGE', cls: 'neutral' };
  }, [marketSections]);

  // Portfolio metrics
  const port = useMemo(() => {
    const rawHoldings = (portfolioSummary?.enrichedHoldings || []).filter(h => (Number(h.valTRY) || 0) > 1);
    const totalValTRY = Number(portfolioSummary?.totalValTRY) || 0;
    const totalValUSD = Number(portfolioSummary?.totalValUSD) || 0;
    const dayPLTRY = Number(portfolioSummary?.dayPLTRY) || 0;
    const dayPLUSD = Number(portfolioSummary?.dayPLUSD) || 0;
    const dayPLPct = Number(portfolioSummary?.dayPLPct) || 0;
    const unrealTRY = Number(portfolioSummary?.unrealizedProfitTRY) || 0;
    const unrealUSD = Number(portfolioSummary?.unrealizedProfitUSD) || 0;
    const unrealPct = Number(portfolioSummary?.unrealizedReturnPct) || 0;
    const consolTRY = Number(portfolioSummary?.consolidatedProfitTRY) || 0;
    const consolUSD = Number(portfolioSummary?.consolidatedProfitUSD) || 0;
    const realizedTRY = Number(portfolioSummary?.realizedProfitTRY) || 0;
    const realizedUSD = Number(portfolioSummary?.realizedProfitUSD) || 0;

    const xautTRY = rawHoldings
      .filter(h => (h.ticker || '').toUpperCase().startsWith('XAUT'))
      .reduce((acc, h) => acc + (Number(h.valTRY) || 0), 0);
    const shieldTRY = (Number(portfolioSummary?.totalLiquidTRY) || 0) + xautTRY;
    const shieldPct = totalValTRY > 0 ? (shieldTRY / totalValTRY) * 100 : 0;

    const filtered = rawHoldings.filter(h => {
      if (holdingFilter === 'crypto') return h.type === 'Kripto';
      if (holdingFilter === 'stock') return h.type !== 'Kripto';
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (holdingSort === 'day') return (Number(b.changePct) || 0) - (Number(a.changePct) || 0);
      if (holdingSort === 'pl') return (Number(b.profitTRY) || 0) - (Number(a.profitTRY) || 0);
      return (Number(b.valTRY) || 0) - (Number(a.valTRY) || 0);
    });

    return {
      holdings: sorted,
      totalCount: rawHoldings.length,
      totalValTRY,
      totalValUSD,
      dayPLTRY,
      dayPLUSD,
      dayPLPct,
      unrealTRY,
      unrealUSD,
      unrealPct,
      consolTRY,
      consolUSD,
      realizedTRY,
      realizedUSD,
      shieldTRY,
      shieldPct,
      totalGoldValTRY: Number(portfolioSummary?.totalGoldValTRY) || 0,
      totalGrams: Number(portfolioSummary?.totalGrams) || 0,
      goldProfitTRY: Number(portfolioSummary?.goldProfitTRY) || 0,
      goldReturnPct: Number(portfolioSummary?.goldReturnPct) || 0,
      ppfBalanceTRY: Number(portfolioSummary?.ppfBalanceTRY) || 0,
      totalFreeCashTRY: Number(portfolioSummary?.totalFreeCashTRY) || 0
    };
  }, [portfolioSummary, holdingFilter, holdingSort]);

  // Alerts
  const sortedAlerts = useMemo(() => {
    return [...(evaluatedAlerts || [])].sort((a, b) => {
      if (a.isTriggered !== b.isTriggered) return a.isTriggered ? -1 : 1;
      if (a.muted !== b.muted) return a.muted ? 1 : -1;
      return Math.abs(Number(a.distancePct) || 999) - Math.abs(Number(b.distancePct) || 999);
    });
  }, [evaluatedAlerts]);
  const triggeredCount = useMemo(() => sortedAlerts.filter(a => a.isTriggered).length, [sortedAlerts]);

  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  const latestCloudCompass = useMemo(() => {
    const keys = Object.keys(compassMap)
      .filter(k => compassMap[k] && compassMap[k].editionTitle)
      .sort((a, b) => b.localeCompare(a));
    return keys.length > 0 ? compassMap[keys[0]] : null;
  }, [compassMap]);

  // Active Compass (Cloud editorial for date, latest CIO on weekends/early morning, or live fallback)
  const activeCompass = useMemo(() => {
    const cloud = compassMap[compassDate];
    if (cloud && cloud.editionTitle) return { ...cloud, isCloud: true, isLatestFallback: false };
    if (compassDate === todayISO && latestCloudCompass) {
      return { ...latestCloudCompass, isCloud: true, isLatestFallback: true };
    }
    const { spx, ndx, vix, dxy, brent, bist100, effGram } = marketSections.raw;
    return {
      date: compassDate,
      editionTitle: `${regime.label}: Canlı Piyasa & Portföy Özeti`,
      themeSummary: `S&P 500 ${fmtPct(spx.changePct)}, Nasdaq ${fmtPct(ndx.changePct)}, VIX ${fmtPriceSmart(vix.price, 1)}, DXY ${fmtPriceSmart(dxy.price, 2)}. BIST 100 ${fmtPriceSmart(bist100.price, 0)} (${fmtPct(bist100.changePct)}), Gram Altın ₺${fmtPriceSmart(effGram, 0)}.`,
      regimeTag: regime.label,
      tags: ['Canlı Sentez', `VIX ${fmtPriceSmart(vix.price, 1)}`, `Brent $${fmtPriceSmart(brent.price, 0)}`],
      globalSection: `Küresel piyasalarda VIX ${fmtPriceSmart(vix.price, 2)} ve DXY ${fmtPriceSmart(dxy.price, 2)} seviyesinde fiyatlanıyor. Brent petrol $${fmtPriceSmart(brent.price, 2)} (${fmtPct(brent.changePct)}) ile enerji maliyet dengesini belirliyor.`,
      turkeySection: `BIST 100 ${fmtPriceSmart(bist100.price, 0)} puan (${fmtPct(bist100.changePct)}), USD/TRY ₺${fmtPriceSmart(usdtry, 2)}. Portföyünüzde %${port.shieldPct.toFixed(1)} oranındaki Altın + Nakit kalkanı dalgalanmaya karşı koruma sağlıyor.`,
      causalMatrix: [],
      compassRules: [
        { title: 'Kapanış Teyidi Kuralı', detail: 'Gün içi iğnelere kapılmadan ardışık 2 gün kapanış teyidini bekle.' },
        { title: 'Alarm Disiplini', detail: triggeredCount > 0 ? `${triggeredCount} aktif alarm tetiklenmiş durumda; Portföy sekmesinden kontrol et.` : 'Tüm alarmlar nöbette; plan dışı duygusal işlem yapma.' }
      ],
      sourceLabel: 'Canlı Dinamik Sentez',
      isCloud: false,
      isLatestFallback: false
    };
  }, [compassMap, compassDate, todayISO, latestCloudCompass, marketSections, regime, usdtry, port.shieldPct, triggeredCount]);

  const handleGenerateAICompass = async () => {
    if (isGeneratingAI) return;
    setIsGeneratingAI(true);
    try {
      const res = await fetch('/api/generate-compass?force=1', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data?.status === 'success') {
        setCompassDate(data.date || todayISO);
        if (showToast) showToast('Günün CIO Pusulası güncellendi!', '✨');
      } else if (data?.status === 'missing_key') {
        if (showToast) showToast('Vercel’de GEMINI_API_KEY tanımlı değil.', '🔑');
      } else {
        if (showToast) showToast(data?.message || 'Pusula üretilemedi.', '⚠️');
      }
    } catch {
      if (showToast) showToast('Bulut AI bağlantısı başarısız.', '⚠️');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const upcomingCatalysts = useMemo(() => {
    return BASELINE_CATALYSTS
      .map(c => ({ ...c, daysLeft: calculateDayDiff(c.date) }))
      .filter(c => c.daysLeft >= 0)
      .slice(0, 4);
  }, []);

  const isUSD = currentCurrency === 'USD';

  const handleRefresh = async () => {
    if (fetchMarketData) await fetchMarketData(true);
    if (showToast) showToast('Canlı veriler güncellendi.', '🔄');
  };

  const handleAddAction = (e) => {
    e.preventDefault();
    const txt = newAction.trim();
    if (!txt) return;
    updateTodayJournal({ actions: [...(todayJournal.actions || []), { id: `mact_${Date.now()}`, text: txt, done: false }] }, true);
    setNewAction('');
  };

  return (
    <div className="mobile-shell">
      {/* ==================== TOP STICKY APP BAR ==================== */}
      <header className="mobile-topbar">
        <div className="mobile-brand">
          <span className="mobile-brand-dot" />
          <div>
            <div className="mobile-brand-title">
              H<sub style={{ fontSize: '0.72em', verticalAlign: '-0.2em', lineHeight: 0, color: 'var(--cyan)', margin: '0 1px' }}>2</sub>B CEP CIO
            </div>
            <div className="mobile-brand-sub mono">
              {lastMarketUpdate
                ? new Date(lastMarketUpdate).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
                : 'Canlı Bulut'}
            </div>
          </div>
        </div>

        <div className="mobile-top-actions">
          <button
            type="button"
            className="mobile-top-pill mono"
            onClick={() => setCurrentCurrency(isUSD ? 'TRY' : 'USD')}
            title="Para Birimi Değiştir"
          >
            {isUSD ? '$ USD' : '₺ TRY'}
          </button>
          <button
            type="button"
            className="mobile-top-icon"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            title="Tema Değiştir"
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            type="button"
            className="mobile-top-icon"
            onClick={handleRefresh}
            disabled={isUpdatingMarket}
            title="Verileri Yenile"
          >
            <RefreshCw size={16} className={isUpdatingMarket ? 'spin' : ''} />
          </button>
          <button
            type="button"
            className="mobile-top-icon"
            onClick={onSwitchToDesktop}
            title="Tam Masaüstü Görünümüne Geç"
          >
            <Monitor size={16} />
          </button>
        </div>
      </header>

      {/* ==================== MAIN SCROLLABLE CONTENT ==================== */}
      <main className="mobile-body">
        {/* ---------- TAB 1: GÜNLÜK BÜLTEN (CIO PUSULA) ---------- */}
        {mobileTab === 'bulletin' && (
          <div className="mobile-stack">
            {/* Compact Portfolio + Regime Pulse Strip */}
            <div className="mobile-pulse-banner" onClick={() => setMobileTab('portfolio')}>
              <div>
                <div className="mobile-pulse-lbl">GÜNLÜK PORTFÖY NABZI</div>
                <div className="mobile-pulse-val mono">
                  {isUSD ? fmtMoneyCompact(port.totalValUSD, 'USD') : fmtMoneyCompact(port.totalValTRY, 'TRY')}
                  <span className={port.dayPLTRY >= 0 ? 'up' : 'down'}>
                    {isUSD ? fmtMoneyCompact(port.dayPLUSD, 'USD', true) : fmtMoneyCompact(port.dayPLTRY, 'TRY', true)} ({fmtPct(port.dayPLPct)})
                  </span>
                </div>
              </div>
              <span className={`mobile-regime-pill ${regime.cls}`}>{regime.label}</span>
            </div>

            {/* CIO A4 Strategic Compass Sheet */}
            <article className="mobile-card mobile-compass-card">
              <div className="mobile-card-head">
                <div className="mobile-card-title">
                  <Compass size={15} style={{ color: 'var(--gold)' }} />
                  <span>GÜNÜN STRATEJİK PUSULASI</span>
                </div>
                <div className="mobile-date-switcher">
                  <button type="button" onClick={() => setCompassDate(d => shiftDateStr(d, -1))} aria-label="Önceki gün">
                    <ChevronLeft size={15} />
                  </button>
                  <span className="mono">{compassDate.slice(5)}</span>
                  <button
                    type="button"
                    onClick={() => setCompassDate(d => shiftDateStr(d, 1))}
                    disabled={compassDate >= todayISO}
                    aria-label="Sonraki gün"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>

              <div className="mobile-compass-meta">
                <span>{formatTRDateShort(activeCompass.date || compassDate)}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={`mobile-src-badge ${activeCompass.isCloud ? 'cio' : 'auto'}`}>
                    {activeCompass.isCloud
                      ? activeCompass.isLatestFallback
                        ? '🏛️ Son CIO'
                        : '🏛️ CIO Editöryal'
                      : '⚡ Canlı Sentez'}
                  </span>
                  <button
                    type="button"
                    className="mobile-ai-btn"
                    onClick={handleGenerateAICompass}
                    disabled={isGeneratingAI}
                    title="AI ile bugünün CIO pusulasını yenile"
                  >
                    <Sparkles size={11} className={isGeneratingAI ? 'spin' : ''} />
                    {isGeneratingAI ? 'Üretiyor...' : 'AI Yenile'}
                  </button>
                </div>
              </div>

              <h1 className="mobile-compass-headline">{activeCompass.editionTitle}</h1>
              <p className="mobile-compass-lead">{activeCompass.themeSummary}</p>

              {Array.isArray(activeCompass.tags) && activeCompass.tags.length > 0 && (
                <div className="mobile-tags">
                  {activeCompass.tags.map((t, i) => (
                    <span key={i} className="mobile-tag">#{t}</span>
                  ))}
                </div>
              )}

              {/* Section 1: Global */}
              <div className="mobile-compass-sec">
                <div className="mobile-sec-heading">
                  <Globe size={13} style={{ color: 'var(--cyan)' }} />
                  KÜRESEL MAKRO & JEOPOLİTİK
                </div>
                {(activeCompass.globalSection || '').split(/\n\n+/).filter(Boolean).map((p, i) => (
                  <p key={i} className="mobile-compass-para">{p}</p>
                ))}
              </div>

              {/* Section 2: Turkey */}
              <div className="mobile-compass-sec">
                <div className="mobile-sec-heading">
                  <ShieldCheck size={13} style={{ color: 'var(--gold)' }} />
                  TÜRKİYE, BIST & ALTIN KALKANI
                </div>
                {(activeCompass.turkeySection || '').split(/\n\n+/).filter(Boolean).map((p, i) => (
                  <p key={i} className="mobile-compass-para">{p}</p>
                ))}
              </div>

              {/* Section 3: Causal Chain Cards */}
              {Array.isArray(activeCompass.causalMatrix) && activeCompass.causalMatrix.length > 0 && (
                <div className="mobile-compass-sec">
                  <div className="mobile-sec-heading">
                    <ArrowRight size={13} style={{ color: 'var(--purple)' }} />
                    NEDEN ➔ SONUÇ ➔ PORTFÖY ETKİSİ
                  </div>
                  <div className="mobile-causal-stack">
                    {activeCompass.causalMatrix.map((row, i) => (
                      <div key={i} className={`mobile-causal-card ${row.direction || 'neutral'}`}>
                        <div className="mobile-causal-cause">{row.cause}</div>
                        <div className="mobile-causal-effect">➔ {row.effect}</div>
                        <div className="mobile-causal-impact">🎯 {row.impact}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 4: Compass Rules */}
              {Array.isArray(activeCompass.compassRules) && activeCompass.compassRules.length > 0 && (
                <div className="mobile-rules-box">
                  <div className="mobile-sec-heading" style={{ color: 'var(--emerald)' }}>
                    <Target size={13} />
                    BUGÜNÜN 3 PUSULA KURALI
                  </div>
                  {activeCompass.compassRules.map((r, i) => (
                    <div key={i} className="mobile-rule-row">
                      <span className="mobile-rule-num mono">{i + 1}</span>
                      <div>
                        <div className="mobile-rule-title">{r.title}</div>
                        <div className="mobile-rule-desc">{r.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            {/* Compact Upcoming Catalysts */}
            <section className="mobile-card">
              <div className="mobile-card-head">
                <div className="mobile-card-title">
                  <Calendar size={14} style={{ color: 'var(--purple)' }} />
                  <span>KRİTİK TARİHLER</span>
                </div>
              </div>
              <div className="mobile-cat-list">
                {upcomingCatalysts.map(c => (
                  <div key={c.id} className="mobile-cat-row">
                    <span className={`mobile-day-pill mono ${c.daysLeft === 0 ? 'today' : c.daysLeft <= 2 ? 'soon' : 'later'}`}>
                      {c.daysLeft === 0 ? 'BUGÜN' : c.daysLeft === 1 ? 'YARIN' : `${c.daysLeft}G`}
                    </span>
                    <span className="mobile-cat-title">{c.title}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Quick Cloud Daily Note */}
            <section className="mobile-card">
              <div className="mobile-card-head">
                <div className="mobile-card-title">
                  <BookOpen size={14} style={{ color: 'var(--emerald)' }} />
                  <span>GÜNLÜK NOTUM (BULUT)</span>
                </div>
                <span className="mobile-muted-mini mono">{todayISO}</span>
              </div>

              {(todayJournal.actions || []).length > 0 && (
                <div className="mobile-checklist">
                  {todayJournal.actions.map(a => (
                    <div key={a.id} className={`mobile-check-item ${a.done ? 'done' : ''}`}>
                      <button
                        type="button"
                        className="mobile-check-btn"
                        onClick={() => updateTodayJournal({
                          actions: todayJournal.actions.map(x => (x.id === a.id ? { ...x, done: !x.done } : x))
                        }, true)}
                      >
                        {a.done ? <CheckCircle2 size={16} style={{ color: 'var(--emerald)' }} /> : <Circle size={16} />}
                        <span>{a.text}</span>
                      </button>
                      <button
                        type="button"
                        className="mobile-del-btn"
                        onClick={() => updateTodayJournal({ actions: todayJournal.actions.filter(x => x.id !== a.id) }, true)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form className="mobile-add-action" onSubmit={handleAddAction}>
                <input
                  type="text"
                  placeholder="+ Hızlı eylem maddesi ekle..."
                  value={newAction}
                  onChange={e => setNewAction(e.target.value)}
                />
                <button type="submit" aria-label="Ekle"><Plus size={16} /></button>
              </form>

              <textarea
                className="mobile-journal-ta"
                rows={3}
                placeholder="Cepten hızlı piyasa/karar notu al (bilgisayarla anında senkronlanır)..."
                value={todayJournal.note || ''}
                onChange={e => updateTodayJournal({ note: e.target.value }, false)}
              />
            </section>
          </div>
        )}

        {/* ---------- TAB 2: PORTFÖY K/Z & ALARMLAR ---------- */}
        {mobileTab === 'portfolio' && (
          <div className="mobile-stack">
            {/* Hero Balance Card */}
            <section className="mobile-card mobile-hero-balance">
              <div className="mobile-hero-top">
                <span className="mobile-hero-lbl">TOPLAM PORTFÖY DEĞERİ</span>
                <span className="mobile-hero-sub mono">
                  {isUSD ? fmtMoney(port.totalValTRY, 'TRY') : fmtMoney(port.totalValUSD, 'USD')}
                </span>
              </div>
              <div className="mobile-hero-big mono">
                {isUSD ? fmtMoney(port.totalValUSD, 'USD') : fmtMoney(port.totalValTRY, 'TRY')}
              </div>

              <div className="mobile-hero-grid">
                <div className="mobile-metric-pill">
                  <span>GÜNLÜK K/Z</span>
                  <strong className={`mono ${port.dayPLTRY >= 0 ? 'up' : 'down'}`}>
                    {isUSD ? fmtMoneyCompact(port.dayPLUSD, 'USD', true) : fmtMoneyCompact(port.dayPLTRY, 'TRY', true)}
                  </strong>
                  <em className={`mono ${port.dayPLPct >= 0 ? 'up' : 'down'}`}>{fmtPct(port.dayPLPct)}</em>
                </div>

                <div className="mobile-metric-pill">
                  <span>AÇIK K/Z</span>
                  <strong className={`mono ${port.unrealTRY >= 0 ? 'up' : 'down'}`}>
                    {isUSD ? fmtMoneyCompact(port.unrealUSD, 'USD', true) : fmtMoneyCompact(port.unrealTRY, 'TRY', true)}
                  </strong>
                  <em className={`mono ${port.unrealPct >= 0 ? 'up' : 'down'}`}>{fmtPct(port.unrealPct)}</em>
                </div>

                <div className="mobile-metric-pill">
                  <span>ALTIN & NAKİT</span>
                  <strong className="mono" style={{ color: 'var(--gold)' }}>%{port.shieldPct.toFixed(1)}</strong>
                  <em className="mono">{fmtMoneyCompact(port.shieldTRY, 'TRY')}</em>
                </div>
              </div>

              {Math.abs(port.realizedTRY) > 1 && (
                <div className="mobile-consol-strip mono">
                  <span>Realize: <strong className={port.realizedTRY >= 0 ? 'up' : 'down'}>{isUSD ? fmtMoneyCompact(port.realizedUSD, 'USD', true) : fmtMoneyCompact(port.realizedTRY, 'TRY', true)}</strong></span>
                  <span>Konsolide Net: <strong className={port.consolTRY >= 0 ? 'up' : 'down'}>{isUSD ? fmtMoneyCompact(port.consolUSD, 'USD', true) : fmtMoneyCompact(port.consolTRY, 'TRY', true)}</strong></span>
                </div>
              )}
            </section>

            {/* Active Alerts Card */}
            {sortedAlerts.length > 0 && (
              <section className="mobile-card">
                <div className="mobile-card-head">
                  <div className="mobile-card-title">
                    <Bell size={14} style={{ color: triggeredCount > 0 ? 'var(--red)' : 'var(--gold)' }} />
                    <span>AKTİF ALARMLAR ({sortedAlerts.length})</span>
                  </div>
                  {triggeredCount > 0 && <span className="mobile-trig-badge">{triggeredCount} TETİKLENDİ</span>}
                </div>
                <div className="mobile-alerts-stack">
                  {sortedAlerts.map(a => {
                    const sym = a.currency === 'TRY' ? '₺' : '$';
                    const isNear = !a.isTriggered && !a.muted && Number(a.distancePct) >= 0 && Number(a.distancePct) <= 6;
                    return (
                      <div key={a.id} className={`mobile-alert-card ${a.isTriggered ? 'trig' : isNear ? 'near' : ''} ${a.muted ? 'muted' : ''}`}>
                        <div className="mobile-alert-row1">
                          <strong>{a.ticker}</strong>
                          <span className="mono">
                            Canlı {sym}{fmtPriceSmart(a.livePrice, 2)} / Tetik {sym}{fmtPriceSmart(a.triggerPrice, 2)}
                          </span>
                        </div>
                        <div className="mobile-alert-row2">
                          <span>{a.note || a.condition}</span>
                          <strong className={`mono ${a.isTriggered ? 'down' : isNear ? 'warn' : 'up'}`}>
                            {a.isTriggered ? '🚨 TETİKLENDİ' : a.muted ? 'Sessiz' : `${Number(a.distancePct).toFixed(1)}%`}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Holdings Filter & Sort Controls */}
            <div className="mobile-controls-bar">
              <div className="mobile-seg-group">
                {[
                  { id: 'all', lbl: `Tümü (${port.totalCount})` },
                  { id: 'stock', lbl: 'Hisse' },
                  { id: 'crypto', lbl: 'Kripto' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    className={holdingFilter === f.id ? 'active' : ''}
                    onClick={() => setHoldingFilter(f.id)}
                  >
                    {f.lbl}
                  </button>
                ))}
              </div>
              <div className="mobile-seg-group">
                {[
                  { id: 'val', lbl: 'Ağırlık' },
                  { id: 'day', lbl: 'Gün %' },
                  { id: 'pl', lbl: 'K/Z' }
                ].map(s => (
                  <button
                    key={s.id}
                    type="button"
                    className={holdingSort === s.id ? 'active' : ''}
                    onClick={() => setHoldingSort(s.id)}
                  >
                    {s.lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Holdings Native Cards */}
            <div className="mobile-holdings-list">
              {port.holdings.map(h => {
                const cleanTk = (h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', '');
                const weightPct = port.totalValTRY > 0 ? ((Number(h.valTRY) || 0) / port.totalValTRY) * 100 : 0;
                const priceSym = h.quoteCurrency === 'USD' ? '$' : '₺';
                const valDisp = isUSD ? fmtMoneyCompact(h.valUSD, 'USD') : fmtMoneyCompact(h.valTRY, 'TRY');
                const plDisp = isUSD ? fmtMoneyCompact(h.profitUSD, 'USD', true) : fmtMoneyCompact(h.profitTRY, 'TRY', true);
                const dayDisp = isUSD ? fmtMoneyCompact(h.dayPLUSD, 'USD', true) : fmtMoneyCompact(h.dayPLTRY, 'TRY', true);
                const chg = Number(h.changePct) || 0;
                const ret = Number(h.returnPct) || 0;

                return (
                  <div key={h.id || h.ticker} className="mobile-holding-card">
                    <div className="mobile-h-row1">
                      <div className="mobile-h-left">
                        <span className="mobile-h-ticker mono">{cleanTk}</span>
                        <span className="mobile-h-weight mono">%{weightPct.toFixed(1)}</span>
                      </div>
                      <div className="mobile-h-val mono">{valDisp}</div>
                    </div>

                    <div className="mobile-h-row2 mono">
                      <span>
                        {priceSym}{fmtPriceSmart(h.livePrice, 2)}
                        <span className={`mobile-inline-chg ${chg >= 0 ? 'up' : 'down'}`}>
                          {fmtPct(chg)}
                        </span>
                      </span>
                      <span className={Number(h.dayPLTRY) >= 0 ? 'up' : 'down'}>
                        Bugün: {dayDisp}
                      </span>
                    </div>

                    <div className="mobile-h-row3 mono">
                      <span className="mobile-h-cost">
                        {Number(h.shares).toLocaleString('tr-TR', { maximumFractionDigits: 3 })} adet • Ort. {h.isHoldingUSD ? '$' : '₺'}{fmtPriceSmart(h.avg_cost, 2)}
                      </span>
                      <span className={`mobile-h-totalpl ${Number(h.profitTRY) >= 0 ? 'up' : 'down'}`}>
                        {plDisp} ({fmtPct(ret)})
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Physical Gold & Cash Summary Card */}
              <div className="mobile-card mobile-shield-summary">
                <div className="mobile-card-title" style={{ marginBottom: 8 }}>
                  <ShieldCheck size={14} style={{ color: 'var(--gold)' }} />
                  <span>ALTIN & LİKİT KALKAN DETAYI</span>
                </div>
                {port.totalGoldValTRY > 0 && (
                  <div className="mobile-shield-row mono">
                    <span>🥇 Fiziki Gram Altın ({port.totalGrams.toFixed(2)} gr)</span>
                    <div style={{ textAlign: 'right' }}>
                      <strong>{fmtMoneyCompact(port.totalGoldValTRY, 'TRY')}</strong>
                      <div className={port.goldProfitTRY >= 0 ? 'up' : 'down'} style={{ fontSize: 11 }}>
                        {fmtMoneyCompact(port.goldProfitTRY, 'TRY', true)} ({fmtPct(port.goldReturnPct)})
                      </div>
                    </div>
                  </div>
                )}
                {port.ppfBalanceTRY > 0 && (
                  <div className="mobile-shield-row mono">
                    <span>🏦 Para Piyasası Fonu (PPF)</span>
                    <strong>{fmtMoneyCompact(port.ppfBalanceTRY, 'TRY')}</strong>
                  </div>
                )}
                <div className="mobile-shield-row mono">
                  <span>💵 Serbest Nakit</span>
                  <strong>{fmtMoneyCompact(port.totalFreeCashTRY, 'TRY')}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ---------- TAB 3: CANLI PİYASA ÖZETİ ---------- */}
        {mobileTab === 'market' && (
          <div className="mobile-stack">
            {marketSections.groups.map(grp => (
              <section key={grp.id} className="mobile-card">
                <div className="mobile-card-head">
                  <div className="mobile-card-title">{grp.title}</div>
                </div>
                <div className="mobile-mkt-grid">
                  {grp.items.map(it => {
                    const isPos = it.invert ? it.chg <= 0 : it.chg >= 0;
                    return (
                      <div key={it.name} className="mobile-mkt-tile">
                        <span className="mobile-mkt-name">{it.name}</span>
                        <strong className="mobile-mkt-price mono">{it.price}</strong>
                        <span className={`mobile-mkt-chg mono ${isPos ? 'up' : 'down'}`}>
                          {isPos ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                          {fmtPct(it.chg)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Compact Live Headlines */}
            {newsList.length > 0 && (
              <section className="mobile-card">
                <div className="mobile-card-head">
                  <div className="mobile-card-title">
                    <Sparkles size={14} style={{ color: 'var(--cyan)' }} />
                    <span>ÖNE ÇIKAN CANLI BAŞLIKLAR</span>
                  </div>
                </div>
                <div className="mobile-news-list">
                  {newsList.map(n => (
                    <a
                      key={n.id}
                      href={n.link || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mobile-news-row"
                    >
                      <div className="mobile-news-text">
                        <div className="mobile-news-src">{n.source || 'Piyasa'} • {n.tag || 'Gündem'}</div>
                        <div className="mobile-news-title">{n.title}</div>
                      </div>
                      <ExternalLink size={14} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* ==================== BOTTOM NATIVE TAB BAR ==================== */}
      <nav className="mobile-bottom-nav" aria-label="Mobil Navigasyon">
        <button
          type="button"
          className={mobileTab === 'bulletin' ? 'active' : ''}
          onClick={() => setMobileTab('bulletin')}
        >
          <Newspaper size={20} />
          <span>Bülten</span>
        </button>

        <button
          type="button"
          className={mobileTab === 'portfolio' ? 'active' : ''}
          onClick={() => setMobileTab('portfolio')}
        >
          <div className="mobile-nav-icon-wrap">
            <Briefcase size={20} />
            {triggeredCount > 0 && <span className="mobile-nav-dot" />}
          </div>
          <span>Portföy</span>
        </button>

        <button
          type="button"
          className={mobileTab === 'market' ? 'active' : ''}
          onClick={() => setMobileTab('market')}
        >
          <Globe size={20} />
          <span>Piyasa</span>
        </button>
      </nav>
    </div>
  );
}
