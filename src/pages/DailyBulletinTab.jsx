import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { db } from '../firebase';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Newspaper,
  Sunrise,
  Sunset,
  RefreshCw,
  Printer,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  Bell,
  ShieldCheck,
  Calendar,
  Plus,
  Trash2,
  BookOpen,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Sparkles,
  Globe,
  Activity,
  Flame,
  Compass,
  ArrowRight,
  Edit3,
  Save,
  X,
  Target,
  Zap
} from 'lucide-react';

// --- Formatting & Helper Utilities ---
const formatTRDateLong = (isoDate) => {
  try {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long'
    });
  } catch {
    return isoDate;
  }
};

const getLocalISODate = (offsetDays = 0) => {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const calculateDayDiff = (targetDateStr) => {
  if (!targetDateStr) return 999;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = targetDateStr.split('-').map(Number);
  const targetMidnight = new Date(y, m - 1, d).getTime();
  return Math.round((targetMidnight - todayMidnight) / 86400000);
};

const formatRelativeTimeTr = (dateInput) => {
  if (!dateInput) return 'Güncel';
  const time = typeof dateInput === 'number' ? dateInput : new Date(dateInput).getTime();
  if (isNaN(time) || time <= 0) return 'Güncel';
  const diffMin = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (diffMin < 2) return 'Az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Dün';
  return `${diffDays} gün önce`;
};

const fmtMoney = (val, curr = 'TRY', signed = false) => {
  const n = Number(val) || 0;
  const sym = curr === 'USD' ? '$' : '₺';
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '-' : '') : (n < 0 ? '-' : '');
  return `${sign}${sym}${Math.abs(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtPct = (val, signed = true) => {
  const n = Number(val) || 0;
  const sign = signed && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
};

const fmtPriceSmart = (val, decimals) => {
  const n = Number(val) || 0;
  if (n === 0) return '—';
  const d = decimals !== undefined ? decimals : (n >= 1000 ? 0 : n >= 10 ? 2 : 3);
  return n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
};

// Portfolio ticker keyword matching for compact personal headlines strip
const TICKER_SYNONYMS = {
  NVDA: ['nvidia', 'nvda', 'jensen huang', 'blackwell', 'rubin'],
  AVGO: ['broadcom', 'avgo', 'hock tan'],
  MU: ['micron', 'hbm', 'dram'],
  DRAM: ['dram', 'micron', 'sk hynix', 'bellek çip', 'memory chip'],
  BE: ['bloom energy', 'fuel cell', 'yakıt hücresi'],
  ANT: ['anthropic', 'claude'],
  BYDNR: ['baydöner', 'baydoner', 'bydnr'],
  ALAB: ['astera labs', 'alab'],
  TSM: ['tsmc', 'taiwan semiconductor'],
  ABBV: ['abbvie', 'abbv'],
  SPCX: ['spacex', 'spcx', 'starlink'],
  BTC: ['bitcoin', 'btc'],
  ETH: ['ethereum', 'eth'],
  XAUT: ['tether gold', 'xaut', 'ons altın', 'altın', 'gold'],
  TUPRS: ['tüpraş', 'tupras', 'tuprs'],
  THYAO: ['thy', 'türk hava yolları', 'thyao'],
  GOOGL: ['alphabet', 'google', 'googl']
};

// Baseline Macro & Portfolio Catalyst Calendar (auto-filters past events > 1 day old)
const DEFAULT_CATALYSTS = [
  {
    id: 'cat_ecb_boe_dec26',
    date: '2026-12-17',
    time: 'TSİ 15:00 & 16:15',
    title: 'İngiltere MB (BoE) & Avrupa MB (ECB) Faiz Kararları',
    category: 'MAKRO KÜRESEL',
    impact: 'KRİTİK',
    tickers: ['DXY', 'XAUT'],
    note: 'Her iki bankada da +25 bp faiz artışı fiyatlanıyor (BoE %4,25 • ECB %2,75). Lagarde mesajları kritik.'
  },
  {
    id: 'cat_mu_earnings_dec26',
    date: '2026-12-17',
    time: 'Kapanış Sonrası (TSİ 00:05)',
    title: 'Micron (MU) Q1 FY27 Bilançosu',
    category: 'BİLANÇO',
    impact: 'KRİTİK',
    tickers: ['MU', 'DRAM', 'NVDA'],
    note: 'Opsiyon piyasası ±%9-10 hareket fiyatlıyor. HBM arz/marj rehberliği MU, DRAM ve NVDA yönünü çizecek.'
  },
  {
    id: 'cat_boj_quad_witching_dec26',
    date: '2026-12-18',
    time: 'Sabah BoJ + Akşam ABD Kapanış',
    title: 'BoJ Faiz Kararı (%1,50) + ABD Quadruple Witching',
    category: 'TÜREV & MAKRO',
    impact: 'KRİTİK',
    tickers: ['NVDA', 'AVGO', 'MU', 'BE'],
    note: 'Japonya 30 yılın en yüksek faizi (carry trade riski) + NVDA 3,6M opsiyon vadesi aynı gün! Piyasa emrinden kaçın.'
  },
  {
    id: 'cat_us_christmas_dec26',
    date: '2026-12-24',
    time: 'Erken Kapanış (TSİ 21:00)',
    title: 'ABD Noel Arifesi Erken Kapanış & 25 Aralık Tatil',
    category: 'TATİL',
    impact: 'ORTA',
    tickers: [],
    note: 'Vade baskısı kalktıktan sonra düşük hacimli yıl sonu "Santa Rally" penceresi.'
  },
  {
    id: 'cat_tuik_dec26',
    date: '2027-01-04',
    time: 'TSİ 10:00',
    title: 'TÜİK Aralık 2026 Yıl Sonu Resmi TÜFE',
    category: 'MAKRO TR',
    impact: 'KRİTİK',
    tickers: ['BIST100', 'BYDNR'],
    note: '2026 yıl sonu enflasyon gerçekleşmesi ve Ocak TCMB faiz patikası için belirleyici.'
  },
  {
    id: 'cat_us_cpi_jan27',
    date: '2027-01-13',
    time: 'TSİ 16:30',
    title: 'ABD Aralık 2026 TÜFE (CPI) Enflasyon Verisi',
    category: 'MAKRO ABD',
    impact: 'KRİTİK',
    tickers: ['NVDA', 'AVGO', 'XAUT'],
    note: 'Ocak FOMC faiz artışı beklentisi (~%80) ve DXY yönü üzerinde ana belirleyici.'
  },
  {
    id: 'cat_tcmb_ppk_jan27',
    date: '2027-01-21',
    time: 'TSİ 14:00',
    title: 'TCMB Ocak 2027 PPK Faiz Kararı',
    category: 'MAKRO TR',
    impact: 'KRİTİK',
    tickers: ['BIST100', 'BYDNR'],
    note: 'Aralıkta %36 pas geçildikten sonra 2027 yılının ilk para politikası kararı.'
  },
  {
    id: 'cat_fomc_jan27',
    date: '2027-01-27',
    time: 'TSİ 22:00',
    title: 'Fed FOMC Ocak 2027 Faiz Kararı & Basın Toplantısı',
    category: 'MAKRO ABD',
    impact: 'KRİTİK',
    tickers: ['NVDA', 'AVGO', 'MU', 'BE', 'BTC'],
    note: 'Yeni 25 bp artış fiyatlamasının test edileceği kritik toplantı.'
  }
];

const MOOD_OPTIONS = [
  { id: 'calm', label: '🟢 Sakin & Disiplinli', desc: 'Plana sadık kal, veriye göre hareket et.' },
  { id: 'cautious', label: '🟡 Temkinli İzleme', desc: 'Yüksek volatilite — acele emir yok, kapanışları bekle.' },
  { id: 'hands_off', label: '🔴 İşlem Yapma Modu', desc: 'Duygusal baskı / gürültü yüksek. Bugün sadece gözlem.' }
];

export default function DailyBulletinTab({ onSelectStock, onOpenAlertsModal }) {
  const {
    marketQuotes,
    usdtry,
    gramGoldPrice,
    lastMarketUpdate,
    isUpdatingMarket,
    fetchMarketData,
    portfolioSummary,
    evaluatedAlerts,
    positionTheses,
    currentCurrency,
    showToast
  } = useApp();

  const todayISO = getLocalISODate(0);

  // Edition Mode
  const [editionMode, setEditionMode] = useState(() => (new Date().getHours() < 15 ? 'morning' : 'evening'));
  const [copiedMd, setCopiedMd] = useState(false);

  // Live RSS news (used silently for Portfolio-Matched Headlines Strip & Live Auto Compass Synthesis)
  const [liveNewsList, setLiveNewsList] = useState([]);
  const [isRefreshingNews, setIsRefreshingNews] = useState(false);

  // --- CLOUD A4 STRATEGIC COMPASS STATE (Firestore `daily_compass`) ---
  const [compassDate, setCompassDate] = useState(todayISO);
  const [compassSourcePref, setCompassSourcePref] = useState('editorial'); // 'editorial' | 'auto'
  const [compassMap, setCompassMap] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_daily_compass_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [isEditingCompass, setIsEditingCompass] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [compassSaving, setCompassSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'daily_compass'),
      (snap) => {
        const nextMap = {};
        snap.docs.forEach(d => {
          nextMap[d.id] = { ...d.data(), id: d.id };
        });
        setCompassMap(prev => {
          const merged = { ...prev, ...nextMap };
          try {
            localStorage.setItem('bloomberg_daily_compass_v1', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const savedCompassDates = useMemo(() => {
    return Object.keys(compassMap)
      .filter(k => compassMap[k] && compassMap[k].editionTitle)
      .sort((a, b) => b.localeCompare(a));
  }, [compassMap]);

  // --- CUSTOM CATALYSTS ---
  const [customCatalysts, setCustomCatalysts] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_bulletin_catalysts_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [showAddCatalyst, setShowAddCatalyst] = useState(false);
  const [newCatalyst, setNewCatalyst] = useState({ date: todayISO, title: '', category: 'ÖZEL', impact: 'YÜKSEK', note: '' });

  const saveCustomCatalysts = (list) => {
    setCustomCatalysts(list);
    try {
      localStorage.setItem('bloomberg_bulletin_catalysts_v1', JSON.stringify(list));
    } catch {}
  };

  // --- CLOUD DAILY INVESTOR JOURNAL (Firestore `daily_bulletins`) ---
  const [selectedJournalDate, setSelectedJournalDate] = useState(todayISO);
  const [journalMap, setJournalMap] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_daily_journal_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [newActionText, setNewActionText] = useState('');
  const [cloudSaveState, setCloudSaveState] = useState('synced');
  const saveTimerRef = useRef(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'daily_bulletins'),
      (snap) => {
        const nextMap = {};
        snap.docs.forEach(d => {
          nextMap[d.id] = { ...d.data(), id: d.id };
        });
        setJournalMap(prev => {
          const merged = { ...prev, ...nextMap };
          try {
            localStorage.setItem('bloomberg_daily_journal_v1', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const currentJournal = useMemo(() => {
    return journalMap[selectedJournalDate] || {
      date: selectedJournalDate,
      mood: 'calm',
      note: '',
      actions: []
    };
  }, [journalMap, selectedJournalDate]);

  const savedJournalDates = useMemo(() => {
    return Object.keys(journalMap)
      .filter(k => {
        const entry = journalMap[k];
        return entry && ((entry.note && entry.note.trim().length > 0) || (Array.isArray(entry.actions) && entry.actions.length > 0));
      })
      .sort((a, b) => b.localeCompare(a));
  }, [journalMap]);

  const updateJournalEntry = useCallback((patch, immediate = false) => {
    setCloudSaveState('saving');
    setJournalMap(prev => {
      const existing = prev[selectedJournalDate] || {
        date: selectedJournalDate,
        mood: 'calm',
        note: '',
        actions: []
      };
      const updated = {
        ...existing,
        ...patch,
        date: selectedJournalDate,
        updatedAt: new Date().toISOString()
      };
      const nextMap = { ...prev, [selectedJournalDate]: updated };
      try {
        localStorage.setItem('bloomberg_daily_journal_v1', JSON.stringify(nextMap));
      } catch {}

      const persistToCloud = () => {
        setDoc(doc(db, 'daily_bulletins', selectedJournalDate), updated, { merge: true })
          .then(() => setCloudSaveState('synced'))
          .catch(() => setCloudSaveState('offline'));
      };

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (immediate) {
        persistToCloud();
      } else {
        saveTimerRef.current = setTimeout(persistToCloud, 650);
      }

      return nextMap;
    });
  }, [selectedJournalDate]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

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

  // --- FETCH LIVE NEWS (for portfolio matching & live auto synthesis) ---
  const refreshLiveNews = useCallback(async (force = false) => {
    setIsRefreshingNews(true);
    try {
      const res = await fetch(`/api/market?type=news${force ? '&force=1' : ''}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'success' && Array.isArray(data.news)) {
          setLiveNewsList(data.news);
        }
      }
    } catch {} finally {
      setIsRefreshingNews(false);
    }
  }, []);

  useEffect(() => {
    refreshLiveNews(false);
  }, [refreshLiveNews]);

  const handleFullRefresh = async () => {
    await Promise.all([
      fetchMarketData ? fetchMarketData(true) : Promise.resolve(),
      refreshLiveNews(true)
    ]);
    if (showToast) showToast('Günlük bülten verileri güncellendi.', '📰');
  };

  // --- QUOTE RESOLUTION ---
  const qOf = useCallback((...keys) => {
    for (const k of keys) {
      if (marketQuotes && marketQuotes[k] && Number(marketQuotes[k].price) > 0) {
        return marketQuotes[k];
      }
    }
    return { price: 0, changePct: 0 };
  }, [marketQuotes]);

  const marketGroups = useMemo(() => {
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

    const effectiveGram = Number(gramGoldPrice) || ((Number(onsGold.price) || 0) / 31.1035) * (Number(usdtry) || 49.3);
    const gramChg = (Number(onsGold.changePct) || 0) + (Number(usdTryQ.changePct) || 0);

    return {
      raw: { bist100, usdTryQ, effectiveGram, gramChg, onsGold, silver, brent, btc, spx, ndx, us10y, dxy, vix, nikkei, kospi, hangSeng, taiex },
      sections: [
        {
          id: 'tr',
          title: '🇹🇷 Türkiye & TL',
          items: [
            { label: 'BIST 100', price: fmtPriceSmart(bist100.price, 0), chg: Number(bist100.changePct) || 0 },
            { label: 'USD / TRY', price: `₺${fmtPriceSmart(usdtry || usdTryQ.price, 2)}`, chg: Number(usdTryQ.changePct) || 0 },
            { label: 'Gram Altın', price: `₺${fmtPriceSmart(effectiveGram, 0)}`, chg: gramChg }
          ]
        },
        {
          id: 'us',
          title: '🇺🇸 ABD & Tahvil',
          items: [
            { label: 'S&P 500', price: fmtPriceSmart(spx.price, 0), chg: Number(spx.changePct) || 0 },
            { label: 'Nasdaq', price: fmtPriceSmart(ndx.price, 0), chg: Number(ndx.changePct) || 0 },
            { label: 'ABD 10Y', price: `%${fmtPriceSmart(us10y.price, 2)}`, chg: Number(us10y.changePct) || 0, invertColor: true },
            { label: 'DXY Endeks', price: fmtPriceSmart(dxy.price, 2), chg: Number(dxy.changePct) || 0, invertColor: true },
            { label: 'VIX Korku', price: fmtPriceSmart(vix.price, 2), chg: Number(vix.changePct) || 0, invertColor: true }
          ]
        },
        {
          id: 'asia',
          title: '🌏 Uzak Doğu',
          items: [
            { label: 'Nikkei 225', price: fmtPriceSmart(nikkei.price, 0), chg: Number(nikkei.changePct) || 0 },
            { label: 'KOSPI', price: fmtPriceSmart(kospi.price, 0), chg: Number(kospi.changePct) || 0 },
            { label: 'Hang Seng', price: fmtPriceSmart(hangSeng.price, 0), chg: Number(hangSeng.changePct) || 0 },
            { label: 'TAIEX', price: fmtPriceSmart(taiex.price, 0), chg: Number(taiex.changePct) || 0 }
          ]
        },
        {
          id: 'comm',
          title: '🪙 Emtia & Kripto',
          items: [
            { label: 'Ons Altın', price: `$${fmtPriceSmart(onsGold.price, 0)}`, chg: Number(onsGold.changePct) || 0 },
            { label: 'Gümüş', price: `$${fmtPriceSmart(silver.price, 2)}`, chg: Number(silver.changePct) || 0 },
            { label: 'Brent Petrol', price: `$${fmtPriceSmart(brent.price, 2)}`, chg: Number(brent.changePct) || 0 },
            { label: 'Bitcoin', price: `$${fmtPriceSmart(btc.price, 0)}`, chg: Number(btc.changePct) || 0 }
          ]
        }
      ]
    };
  }, [qOf, usdtry, gramGoldPrice]);

  // --- MARKET REGIME ENGINE ---
  const marketRegime = useMemo(() => {
    const { vix, spx, ndx, bist100, dxy } = marketGroups.raw;
    const vixVal = Number(vix.price) || 16;
    const eqAvg = ((Number(spx.changePct) || 0) + (Number(ndx.changePct) || 0)) / 2;
    const bistChg = Number(bist100.changePct) || 0;

    if (vixVal >= 22 || eqAvg <= -1.2) {
      return {
        label: 'SAVUNMA MODU (RISK-OFF)',
        badgeColor: 'var(--red)',
        bg: 'rgba(239, 68, 68, 0.14)',
        border: 'rgba(239, 68, 68, 0.35)',
        summary: `VIX ${vixVal.toFixed(1)} • Küresel riskten kaçış belirgin; nakit/altın kalkanı ve stop disiplini ön planda.`
      };
    }
    if (vixVal <= 17 && eqAvg >= 0.25 && bistChg >= -0.3) {
      return {
        label: 'RİSK İŞTAHI (RISK-ON)',
        badgeColor: 'var(--emerald)',
        bg: 'rgba(16, 185, 129, 0.14)',
        border: 'rgba(16, 185, 129, 0.35)',
        summary: `VIX ${vixVal.toFixed(1)} • DXY ${fmtPriceSmart(dxy.price, 2)} • Küresel iştah destekleyici, kârlı pozisyonları koruma zemini güçlü.`
      };
    }
    return {
      label: 'TEMKİNLİ DENGE',
      badgeColor: 'var(--gold)',
      bg: 'rgba(245, 158, 11, 0.14)',
      border: 'rgba(245, 158, 11, 0.35)',
      summary: `VIX ${vixVal.toFixed(1)} • DXY ${fmtPriceSmart(dxy.price, 2)} • Seçici fiyatlama hâkim; acele etmeden destek/kapanış teyidi izlenmeli.`
    };
  }, [marketGroups]);

  // --- PERSONAL PORTFOLIO X-RAY ---
  const portfolioXRay = useMemo(() => {
    const holdings = (portfolioSummary?.enrichedHoldings || []).filter(h => (Number(h.valTRY) || 0) > 1);
    const totalValTRY = Number(portfolioSummary?.totalValTRY) || 0;
    const totalValUSD = Number(portfolioSummary?.totalValUSD) || 0;
    const dayPLTRY = Number(portfolioSummary?.dayPLTRY) || 0;
    const dayPLUSD = Number(portfolioSummary?.dayPLUSD) || 0;
    const dayPLPct = Number(portfolioSummary?.dayPLPct) || 0;

    const xautValTRY = holdings
      .filter(h => (h.ticker || '').toUpperCase().startsWith('XAUT'))
      .reduce((acc, h) => acc + (Number(h.valTRY) || 0), 0);
    const shieldTRY = (Number(portfolioSummary?.totalLiquidTRY) || 0) + xautValTRY;
    const shieldPct = totalValTRY > 0 ? (shieldTRY / totalValTRY) * 100 : 0;

    const significant = holdings.filter(h => (Number(h.valTRY) || 0) >= 250);
    const sortedByDay = [...significant].sort((a, b) => (Number(b.changePct) || 0) - (Number(a.changePct) || 0));
    const topGainers = sortedByDay.filter(h => (Number(h.changePct) || 0) > 0).slice(0, 3);
    const topLosers = [...sortedByDay].reverse().filter(h => (Number(h.changePct) || 0) < 0).slice(0, 3);

    const biggestPosImpact = [...significant].sort((a, b) => (Number(b.dayPLTRY) || 0) - (Number(a.dayPLTRY) || 0))[0] || null;
    const biggestNegImpact = [...significant].sort((a, b) => (Number(a.dayPLTRY) || 0) - (Number(b.dayPLTRY) || 0))[0] || null;

    const tickerSet = new Set();
    holdings.forEach(h => {
      const raw = (h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', '');
      if (raw) tickerSet.add(raw);
    });

    return {
      holdings,
      totalValTRY,
      totalValUSD,
      dayPLTRY,
      dayPLUSD,
      dayPLPct,
      shieldTRY,
      shieldPct,
      topGainers,
      topLosers,
      biggestPosImpact,
      biggestNegImpact,
      tickerSet
    };
  }, [portfolioSummary]);

  // --- ALERT RADAR SORTING ---
  const sortedAlerts = useMemo(() => {
    return [...(evaluatedAlerts || [])].sort((a, b) => {
      if (a.isTriggered !== b.isTriggered) return a.isTriggered ? -1 : 1;
      if (a.muted !== b.muted) return a.muted ? 1 : -1;
      return Math.abs(Number(a.distancePct) || 999) - Math.abs(Number(b.distancePct) || 999);
    });
  }, [evaluatedAlerts]);

  const triggeredAlerts = useMemo(() => sortedAlerts.filter(a => a.isTriggered), [sortedAlerts]);
  const approachingAlerts = useMemo(
    () => sortedAlerts.filter(a => !a.isTriggered && !a.muted && Number(a.distancePct) >= 0 && Number(a.distancePct) <= 6),
    [sortedAlerts]
  );

  // --- PORTFOLIO-MATCHED COMPACT HEADLINES ---
  const portfolioMatchedNews = useMemo(() => {
    const matchedList = [];
    liveNewsList.forEach(item => {
      const matched = new Set();
      const text = `${item.title || ''} ${item.summary || ''} ${(item.tickers || []).join(' ')}`.toLowerCase();
      if (Array.isArray(item.tickers)) {
        item.tickers.forEach(t => {
          const clean = String(t).toUpperCase().replace('.IS', '').replace('-USD', '');
          if (portfolioXRay.tickerSet.has(clean)) matched.add(clean);
        });
      }
      portfolioXRay.tickerSet.forEach(tk => {
        const syns = TICKER_SYNONYMS[tk] || [tk.toLowerCase()];
        for (const kw of syns) {
          if (kw.length >= 3 && text.includes(kw)) {
            matched.add(tk);
            break;
          }
        }
      });
      if (matched.size > 0) {
        matchedList.push({ ...item, portfolioMatches: Array.from(matched) });
      }
    });
    return matchedList.slice(0, 4);
  }, [liveNewsList, portfolioXRay.tickerSet]);

  // --- CATALYST CALENDAR ---
  const upcomingCatalysts = useMemo(() => {
    const all = [...DEFAULT_CATALYSTS, ...customCatalysts].map(c => ({
      ...c,
      daysLeft: calculateDayDiff(c.date)
    }));
    return all
      .filter(c => c.daysLeft >= -1)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [customCatalysts]);

  // --- LIVE AUTO-SYNTHESIZED A4 COMPASS (Fallback when no Firestore editorial exists for selected date) ---
  const liveAutoCompass = useMemo(() => {
    const { spx, ndx, us10y, dxy, vix, brent, onsGold, bist100, usdTryQ, effectiveGram, nikkei, kospi } = marketGroups.raw;
    const spxChg = Number(spx.changePct) || 0;
    const ndxChg = Number(ndx.changePct) || 0;
    const us10yVal = Number(us10y.price) || 0;
    const dxyVal = Number(dxy.price) || 0;
    const dxyChg = Number(dxy.changePct) || 0;
    const vixVal = Number(vix.price) || 0;
    const brentVal = Number(brent.price) || 0;
    const brentChg = Number(brent.changePct) || 0;
    const goldVal = Number(onsGold.price) || 0;
    const goldChg = Number(onsGold.changePct) || 0;
    const bistVal = Number(bist100.price) || 0;
    const bistChg = Number(bist100.changePct) || 0;
    const usdVal = Number(usdtry) || Number(usdTryQ.price) || 0;

    const topGeoHeadline = liveNewsList.find(n =>
      /petrol|oil|iran|irak|körfez|savaş|tarife|gümrük|trump|rusya|ukrayna|çin|tayvan|jeopolitik/i.test(`${n.title} ${n.summary}`)
    );
    const topMacroHeadline = liveNewsList.find(n =>
      /fed|fomc|ecb|boe|boj|tcmb|faiz|enflasyon|tüfe|tahvil/i.test(`${n.title} ${n.summary}`)
    );

    const globalTone = spxChg >= 0.3 && ndxChg >= 0.3
      ? 'Küresel risk iştahı teknoloji öncülüğünde dengeli-pozitif'
      : spxChg <= -0.5 || ndxChg <= -0.5
        ? 'Küresel hisse senetlerinde faiz ve likidite kaynaklı temkinli satış baskısı hâkim'
        : 'Küresel borsalarda yön arayışı ve seçici fiyatlama öne çıkıyor';

    const energyClause = Math.abs(brentChg) >= 1.2
      ? `Brent petrolün ${fmtPct(brentChg)} hareketle $${fmtPriceSmart(brentVal, 2)} bandına yerleşmesi, enerji geçişkenliği üzerinden enflasyon ve merkez bankası fiyatlamalarını doğrudan etkiliyor.`
      : `Brent petrol $${fmtPriceSmart(brentVal, 2)} (${fmtPct(brentChg)}) seviyesinde sakin kalarak maliyet baskısını sınırlı tutuyor.`;

    const globalParagraph1 = `${globalTone}. ABD tarafında S&P 500 ${fmtPct(spxChg)}, Nasdaq ${fmtPct(ndxChg)} performans gösterirken; ABD 10 yıllık tahvil faizinin %${fmtPriceSmart(us10yVal, 2)} ve Dolar Endeksi'nin (DXY) ${fmtPriceSmart(dxyVal, 2)} (${fmtPct(dxyChg)}) bölgesinde kalması büyüme hisselerinin çarpanları üzerinde belirleyici olmaya devam ediyor. Korku endeksi VIX ${fmtPriceSmart(vixVal, 2)} seviyesinde fiyatlanıyor.`;

    const globalParagraph2 = `Asya seansında Nikkei 225 ${fmtPct(nikkei.changePct)}, KOSPI ${fmtPct(kospi.changePct)} ile küresel çip ve ihracat zincirine sinyal veriyor. ${energyClause}${topGeoHeadline ? ` Gündemdeki öne çıkan başlık: "${topGeoHeadline.title}".` : ''}${topMacroHeadline ? ` Makro cephede izlenen ana tema: "${topMacroHeadline.title}".` : ''}`;

    const turkeyParagraph = `Yurt içinde BIST 100 endeksi ${fmtPriceSmart(bistVal, 0)} puan (${fmtPct(bistChg)}) seviyesinde dengelenmeye çalışırken, USD/TRY kuru ₺${fmtPriceSmart(usdVal, 2)} (${fmtPct(usdTryQ.changePct)}) bandında seyrediyor. Yüksek politika faizi ve sıkı finansal koşullar seçici hisse ayrışmasını zorunlu kılıyor; borçsuz, nakit üreten ve döviz bazlı gelir yaratan şirketler görece daha dirençli kalıyor.\n\nDeğerli metallerde Ons Altın $${fmtPriceSmart(goldVal, 0)} (${fmtPct(goldChg)}) seviyesinde DXY ve jeopolitik dengeyi fiyatlarken, Gram Altın ₺${fmtPriceSmart(effectiveGram, 0)} ile portföyünüzdeki %${portfolioXRay.shieldPct.toFixed(1)}'lik savunma kalkanının ana taşıyıcısı olmaya devam ediyor.`;

    const nextCat = upcomingCatalysts[0];

    return {
      date: compassDate,
      editionTitle: `${marketRegime.label}: Likidite, Dolar Gücü ve Seçici Pozisyonlanma`,
      themeSummary: `Piyasalar ABD tahvil getirileri (%${fmtPriceSmart(us10yVal, 2)}), DXY (${fmtPriceSmart(dxyVal, 2)}) ve enerji/jeopolitik fiyatlamalar arasında denge arıyor. Portföyünüzde %${portfolioXRay.shieldPct.toFixed(1)} altın/nakit kalkanı korunurken, alarmlar ve kapanış teyidi ana pusula olmalı.`,
      regimeTag: marketRegime.label,
      tags: ['Canlı Makro Sentez', `VIX ${fmtPriceSmart(vixVal, 1)}`, `DXY ${fmtPriceSmart(dxyVal, 1)}`, `Brent $${fmtPriceSmart(brentVal, 0)}`, `BIST ${fmtPct(bistChg)}`],
      globalSection: `${globalParagraph1}\n\n${globalParagraph2}`,
      turkeySection: turkeyParagraph,
      causalMatrix: [
        {
          cause: `ABD 10Y (%${fmtPriceSmart(us10yVal, 2)}) & DXY (${fmtPriceSmart(dxyVal, 2)}, ${fmtPct(dxyChg)})`,
          effect: dxyChg >= 0 ? 'Küresel likidite daralıyor, yüksek çarpanlı teknoloji ve gelişen piyasalarda baskı artıyor.' : 'Doların gevşemesi riskli varlıklar ve ons altın üzerindeki baskıyı hafifletiyor.',
          impact: 'NVDA, AVGO, MU, BE gibi ABD büyüme hisselerinde destek/kapanış disiplini kritik.',
          direction: dxyChg >= 0.25 ? 'risk' : dxyChg <= -0.25 ? 'opportunity' : 'neutral'
        },
        {
          cause: `Brent Petrol ($${fmtPriceSmart(brentVal, 2)}, ${fmtPct(brentChg)}) & Jeopolitik Risk Primi`,
          effect: brentChg >= 1 ? 'Enerji maliyetleri üzerinden enflasyon yapışkanlığı algısı güçleniyor, merkez bankaları şahin kalıyor.' : 'Enerji tarafında sakinlik dezenflasyon patikasını ve sanayi marjlarını destekliyor.',
          impact: 'Altın (Gram + XAUT) jeopolitik sigorta görevini korur; BIST sanayi marjları izlenir.',
          direction: brentChg >= 1.5 ? 'risk' : 'neutral'
        },
        {
          cause: `BIST 100 (${fmtPriceSmart(bistVal, 0)}, ${fmtPct(bistChg)}) & Sıkı TL Likiditesi`,
          effect: 'Yüksek mevduat/PPF getirisi yerli yatırımcıyı temkinli tutuyor; hisse bazlı bilanço kalitesi öne çıkıyor.',
          impact: 'BYDNR pozisyonunda 13,00 TL 2-günlük stop ve 15,50 TL kademeli azaltım planına sadık kalınmalı.',
          direction: bistChg >= 0.5 ? 'opportunity' : bistChg <= -0.8 ? 'risk' : 'neutral'
        },
        ...(nextCat
          ? [{
              cause: `Yaklaşan Katalizör: ${nextCat.title} (${nextCat.daysLeft === 0 ? 'BUGÜN' : nextCat.daysLeft === 1 ? 'YARIN' : `${nextCat.daysLeft} gün`})`,
              effect: nextCat.note || 'Olay öncesi/sonrası volatilite ve opsiyon fiyatlamalarında sert genişleme beklenir.',
              impact: 'Gün içi iğnelere karşı piyasa emrinden kaçın; limit emir ve günlük kapanış kuralı uygula.',
              direction: 'risk'
            }]
          : [])
      ],
      compassRules: [
        {
          title: 'Kapanış Teyidi Olmadan Panik İşlem Yok',
          detail: 'Gün içi sert iğneler özellikle yüksek volatilite dönemlerinde stop avına dönüşür; tüm kritik eşiklerde ardışık 2 günlük kapanış kuralını koru.'
        },
        {
          title: 'Kalkanı Bozmadan Fırsat Bekle',
          detail: `Portföyünüzdeki %${portfolioXRay.shieldPct.toFixed(1)} oranındaki Altın + Nakit zırhı dalgalı dönemlerde hem sermayeyi hem psikolojiyi korur; aşırı konsantrasyona girme.`
        },
        {
          title: 'Alarm & Tez Disiplini',
          detail: triggeredAlerts.length > 0
            ? `Şu an ${triggeredAlerts.length} alarm tetiklenmiş durumda (${triggeredAlerts.map(a => a.ticker).join(', ')}). Kararı ekrana bakarak değil, önceden yazılmış çıkış planına göre ver.`
            : 'Aktif alarmlar nöbette; yeni bir gelişme olmadıkça plan dışı alım/satım üretme.'
        }
      ],
      sourceLabel: 'Canlı Dinamik Sentez',
      isAutoGenerated: true
    };
  }, [marketGroups, marketRegime, portfolioXRay, liveNewsList, upcomingCatalysts, triggeredAlerts, usdtry, compassDate]);

  // Resolve Active Compass (Firestore Editorial for selected date, latest CIO on weekends/early morning, or Live Auto)
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  const cloudEditorialForDate = compassMap[compassDate] || null;
  const latestSavedEditorial = useMemo(() => {
    if (savedCompassDates.length === 0) return null;
    const latestKey = savedCompassDates[0];
    return compassMap[latestKey] || null;
  }, [savedCompassDates, compassMap]);

  const activeCompass = useMemo(() => {
    if (compassSourcePref === 'editorial') {
      if (cloudEditorialForDate && cloudEditorialForDate.editionTitle) {
        return { ...cloudEditorialForDate, isAutoGenerated: false, isLatestFallback: false };
      }
      if (compassDate === todayISO && latestSavedEditorial && latestSavedEditorial.editionTitle) {
        return { ...latestSavedEditorial, isAutoGenerated: false, isLatestFallback: true };
      }
    }
    return { ...liveAutoCompass, isLatestFallback: false };
  }, [compassSourcePref, cloudEditorialForDate, compassDate, todayISO, latestSavedEditorial, liveAutoCompass]);

  const handleGenerateAICompass = async () => {
    if (isGeneratingAI) return;
    setIsGeneratingAI(true);
    try {
      const res = await fetch('/api/generate-compass?force=1', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data?.status === 'success') {
        setCompassDate(data.date || todayISO);
        setCompassSourcePref('editorial');
        if (showToast) showToast('Yeni CIO Stratejik Pusulası üretildi ve buluta yayınlandı!', '✨');
      } else if (data?.status === 'missing_key') {
        if (showToast) showToast('Vercel ortam değişkenlerine ücretsiz GEMINI_API_KEY eklenmesi gerekiyor.', '🔑');
      } else {
        if (showToast) showToast(data?.message || 'AI pusula üretilemedi.', '⚠️');
      }
    } catch {
      if (showToast) showToast('Bulut AI sunucusuna ulaşılamadı (Vercel canlı linkte çalışır).', '⚠️');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const startEditingCompass = () => {
    setEditDraft({
      editionTitle: activeCompass.editionTitle || '',
      themeSummary: activeCompass.themeSummary || '',
      regimeTag: activeCompass.regimeTag || marketRegime.label,
      tagsText: (activeCompass.tags || []).join(', '),
      globalSection: activeCompass.globalSection || '',
      turkeySection: activeCompass.turkeySection || '',
      causalMatrix: (activeCompass.causalMatrix || []).map(r => ({ ...r })),
      compassRules: (activeCompass.compassRules || []).map(r => ({ ...r }))
    });
    setIsEditingCompass(true);
  };

  const handleSaveCompassEdit = async (e) => {
    e.preventDefault();
    if (!editDraft || !editDraft.editionTitle.trim()) return;
    setCompassSaving(true);
    const payload = {
      date: compassDate,
      editionTitle: editDraft.editionTitle.trim(),
      themeSummary: editDraft.themeSummary.trim(),
      regimeTag: editDraft.regimeTag.trim() || marketRegime.label,
      tags: editDraft.tagsText.split(',').map(s => s.trim()).filter(Boolean).slice(0, 6),
      globalSection: editDraft.globalSection.trim(),
      turkeySection: editDraft.turkeySection.trim(),
      causalMatrix: editDraft.causalMatrix.filter(r => r.cause?.trim() || r.effect?.trim()),
      compassRules: editDraft.compassRules.filter(r => r.title?.trim() || r.detail?.trim()),
      sourceLabel: 'CIO Editöryal Pusula',
      updatedAt: new Date().toISOString()
    };
    try {
      setCompassMap(prev => {
        const next = { ...prev, [compassDate]: payload };
        try { localStorage.setItem('bloomberg_daily_compass_v1', JSON.stringify(next)); } catch {}
        return next;
      });
      await setDoc(doc(db, 'daily_compass', compassDate), payload, { merge: true });
      setCompassSourcePref('editorial');
      setIsEditingCompass(false);
      if (showToast) showToast(`${compassDate} Stratejik Pusulası buluta kaydedildi!`, '🧭');
    } catch {
      if (showToast) showToast('Buluta kayıt başarısız, yerel olarak saklandı.', '⚠️');
      setIsEditingCompass(false);
    } finally {
      setCompassSaving(false);
    }
  };

  // --- EXECUTIVE 3-BULLET TL;DR ---
  const executiveBullets = useMemo(() => {
    const { spx, ndx, vix, us10y, bist100, usdTryQ, effectiveGram, gramChg, nikkei, kospi } = marketGroups.raw;
    const isUSD = currentCurrency === 'USD';

    const asiaAvg = ((Number(nikkei.changePct) || 0) + (Number(kospi.changePct) || 0)) / 2;
    const globalText =
      editionMode === 'morning'
        ? `ABD S&P 500 ${fmtPct(spx.changePct)} / Nasdaq ${fmtPct(ndx.changePct)}; Asya'da Nikkei ${fmtPct(nikkei.changePct)}, KOSPI ${fmtPct(kospi.changePct)} (${asiaAvg >= 0 ? 'pozitif' : 'temkinli'}). VIX ${fmtPriceSmart(vix.price, 2)}, ABD 10Y %${fmtPriceSmart(us10y.price, 2)}.`
        : `Küresel cephede S&P 500 ${fmtPct(spx.changePct)}, Nasdaq ${fmtPct(ndx.changePct)}. ABD 10Y %${fmtPriceSmart(us10y.price, 2)}, VIX ${fmtPriceSmart(vix.price, 2)} seviyesinde.`;

    const trText = `BIST 100 ${fmtPriceSmart(bist100.price, 0)} (${fmtPct(bist100.changePct)}), USD/TRY ₺${fmtPriceSmart(usdtry || usdTryQ.price, 2)} (${fmtPct(usdTryQ.changePct)}). Gram Altın ₺${fmtPriceSmart(effectiveGram, 0)} (${fmtPct(gramChg)}) ile %${portfolioXRay.shieldPct.toFixed(1)} kalkanınızı dengeliyor.`;

    const plStr = isUSD ? fmtMoney(portfolioXRay.dayPLUSD, 'USD', true) : fmtMoney(portfolioXRay.dayPLTRY, 'TRY', true);
    const moverNote = portfolioXRay.biggestPosImpact && Number(portfolioXRay.biggestPosImpact.dayPLTRY) > 0
      ? `Destek: ${portfolioXRay.biggestPosImpact.ticker} (${fmtPct(portfolioXRay.biggestPosImpact.changePct)})`
      : 'Artıda ağırlıklı hisse sınırlı';
    const dragNote = portfolioXRay.biggestNegImpact && Number(portfolioXRay.biggestNegImpact.dayPLTRY) < 0
      ? `Baskı: ${portfolioXRay.biggestNegImpact.ticker} (${fmtPct(portfolioXRay.biggestNegImpact.changePct)})`
      : 'belirgin negatif baskı yok';
    const alertNote = triggeredAlerts.length > 0
      ? ` 🚨 ${triggeredAlerts.length} alarm tetiklendi!`
      : approachingAlerts.length > 0
        ? ` ⚠️ ${approachingAlerts[0].ticker} alarm eşiğine yakın.`
        : ' Alarmlar güvenli bölgede.';

    return [
      { id: 'global', icon: Globe, label: 'KÜRESEL & MAKRO', color: 'var(--cyan)', text: globalText },
      { id: 'tr', icon: ShieldCheck, label: 'BIST & ALTIN KALKANI', color: 'var(--gold)', text: trText },
      { id: 'port', icon: Activity, label: 'PORTFÖYÜNÜZÜN NABZI', color: portfolioXRay.dayPLTRY >= 0 ? 'var(--emerald)' : 'var(--red)', text: `Bugün ${plStr} (${fmtPct(portfolioXRay.dayPLPct)}). ${moverNote}; ${dragNote}.${alertNote}` }
    ];
  }, [marketGroups, editionMode, currentCurrency, usdtry, portfolioXRay, triggeredAlerts, approachingAlerts]);

  // --- CATALYST & JOURNAL HANDLERS ---
  const handleAddCustomCatalyst = (e) => {
    e.preventDefault();
    if (!newCatalyst.title.trim() || !newCatalyst.date) return;
    const item = {
      id: `cat_custom_${Date.now()}`,
      date: newCatalyst.date,
      time: 'Kişisel Hatırlatma',
      title: newCatalyst.title.trim(),
      category: newCatalyst.category || 'ÖZEL',
      impact: newCatalyst.impact || 'YÜKSEK',
      tickers: [],
      note: newCatalyst.note.trim(),
      isCustom: true
    };
    saveCustomCatalysts([item, ...customCatalysts]);
    setNewCatalyst({ date: todayISO, title: '', category: 'ÖZEL', impact: 'YÜKSEK', note: '' });
    setShowAddCatalyst(false);
    if (showToast) showToast('Katalizör takvime eklendi.', '📅');
  };

  const handleAddActionItem = (e) => {
    e.preventDefault();
    const text = newActionText.trim();
    if (!text) return;
    const nextActions = [...(currentJournal.actions || []), { id: `act_${Date.now()}`, text, done: false }];
    updateJournalEntry({ actions: nextActions }, true);
    setNewActionText('');
  };

  const toggleActionItem = (id) => {
    const nextActions = (currentJournal.actions || []).map(a => (a.id === id ? { ...a, done: !a.done } : a));
    updateJournalEntry({ actions: nextActions }, true);
  };

  const deleteActionItem = (id) => {
    const nextActions = (currentJournal.actions || []).filter(a => a.id !== id);
    updateJournalEntry({ actions: nextActions }, true);
  };

  // --- MARKDOWN EXPORT (Includes Full A4 Strategic Compass!) ---
  const handleCopyMarkdown = () => {
    const lines = [
      `# 📰 Günlük Stratejik Pusula & Portföy Bülteni — ${formatTRDateLong(compassDate)}`,
      `**Edisyon:** ${editionMode === 'morning' ? '🌅 Sabah Açılış' : '🌇 Akşam Kapanış'} | **Rejim:** ${activeCompass.regimeTag || marketRegime.label}`,
      '',
      `## 🧭 ${activeCompass.editionTitle}`,
      activeCompass.themeSummary || '',
      '',
      '## 🌍 Küresel Makro & Jeopolitik Görünüm',
      activeCompass.globalSection || '',
      '',
      '## 🇹🇷 Türkiye, BIST & Altın Kalkanı',
      activeCompass.turkeySection || '',
      '',
      '## 🔗 Neden ➔ Sonuç ➔ Varlık Etkisi',
      ...(activeCompass.causalMatrix || []).map(r => `- **${r.cause}** ➔ ${r.effect} ➔ *${r.impact}*`),
      '',
      '## 🎯 Günün Yatırımcı Pusulası',
      ...(activeCompass.compassRules || []).map((r, i) => `${i + 1}. **${r.title}:** ${r.detail}`),
      '',
      '---',
      `## Portföy Özeti (${fmtMoney(portfolioXRay.totalValTRY, 'TRY')} | Günlük ${fmtMoney(portfolioXRay.dayPLTRY, 'TRY', true)} / ${fmtPct(portfolioXRay.dayPLPct)})`,
      currentJournal.note?.trim() ? `\n**Günlük Notum:** ${currentJournal.note.trim()}` : ''
    ];

    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopiedMd(true);
      if (showToast) showToast('A4 Stratejik Pusula Markdown olarak panoya kopyalandı!', '📋');
      setTimeout(() => setCopiedMd(false), 2500);
    }).catch(() => {});
  };

  const isUSD = currentCurrency === 'USD';

  return (
    <div className="bulletin-page">
      {/* ==================== 1. EDITORIAL MASTHEAD ==================== */}
      <header className="bulletin-masthead">
        <div className="bulletin-masthead-left">
          <div className="bulletin-edition-row">
            <span className="bulletin-date-tag">
              <Newspaper size={13} />
              {formatTRDateLong(todayISO).toUpperCase()}
            </span>
            <div className="bulletin-edition-toggle no-print">
              <button
                type="button"
                className={editionMode === 'morning' ? 'active' : ''}
                onClick={() => setEditionMode('morning')}
              >
                <Sunrise size={12} /> Sabah
              </button>
              <button
                type="button"
                className={editionMode === 'evening' ? 'active' : ''}
                onClick={() => setEditionMode('evening')}
              >
                <Sunset size={12} /> Akşam
              </button>
            </div>
            {lastMarketUpdate && (
              <span className="bulletin-sync-meta mono">
                Son veri: {new Date(lastMarketUpdate).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <h1 className="bulletin-title">GÜNLÜK PİYASA & PORTFÖY BÜLTENİ</h1>
          <p className="bulletin-subtitle">
            Gürültüden arındırılmış A4 makro-jeopolitik neden-sonuç pusulası, kişisel portföy röntgeni ve disiplin günlüğü.
          </p>
        </div>

        <div className="bulletin-masthead-right">
          <div
            className="bulletin-regime-card"
            style={{ background: marketRegime.bg, borderColor: marketRegime.border }}
          >
            <div className="bulletin-regime-label" style={{ color: marketRegime.badgeColor }}>
              <Sparkles size={13} />
              {marketRegime.label}
            </div>
            <div className="bulletin-regime-desc">{marketRegime.summary}</div>
          </div>

          <div className="bulletin-actions no-print">
            <button
              type="button"
              className="bulletin-action-btn"
              onClick={handleFullRefresh}
              disabled={isUpdatingMarket || isRefreshingNews}
            >
              <RefreshCw size={13} className={isUpdatingMarket || isRefreshingNews ? 'spin' : ''} />
              Yenile
            </button>
            <button type="button" className="bulletin-action-btn" onClick={handleCopyMarkdown}>
              {copiedMd ? <Check size={13} style={{ color: 'var(--emerald)' }} /> : <Copy size={13} />}
              {copiedMd ? 'Kopyalandı' : 'Markdown'}
            </button>
            <button type="button" className="bulletin-action-btn" onClick={() => window.print()}>
              <Printer size={13} />
              A4 PDF / Yazdır
            </button>
          </div>
        </div>
      </header>

      {/* ==================== 2. 3-BULLET EXECUTIVE TL;DR ==================== */}
      <section className="bulletin-tldr-grid">
        {executiveBullets.map(b => {
          const Icon = b.icon;
          return (
            <div key={b.id} className="bulletin-tldr-card">
              <div className="bulletin-tldr-head" style={{ color: b.color }}>
                <Icon size={14} />
                <span>{b.label}</span>
              </div>
              <p className="bulletin-tldr-text">{b.text}</p>
            </div>
          );
        })}
      </section>

      {/* ==================== 3. MAIN 2-COLUMN EDITORIAL COCKPIT ==================== */}
      <div className="bulletin-grid">
        {/* ---------- LEFT COLUMN (~65%): A4 STRATEGIC COMPASS + PORTFOLIO X-RAY ---------- */}
        <div className="bulletin-col-main">
          {/* BLOCK A: A4 DAILY STRATEGIC COMPASS (CAUSE-EFFECT CIO REPORT) */}
          <article className="bulletin-card compass-sheet">
            <div className="compass-top-bar">
              <div className="bulletin-card-title">
                <Compass size={16} style={{ color: 'var(--cyan)' }} />
                <span>GÜNÜN STRATEJİK PUSULASI & NEDEN-SONUÇ ANALİZİ</span>
                <span className={`compass-source-pill ${activeCompass.isAutoGenerated ? 'auto' : 'cio'}`}>
                  {activeCompass.isAutoGenerated
                    ? '⚡ Canlı Sentez'
                    : activeCompass.isLatestFallback
                      ? `🏛️ Son CIO (${activeCompass.date})`
                      : '🏛️ CIO Editöryal'}
                </span>
              </div>

              <div className="compass-toolbar no-print">
                <button
                  type="button"
                  className="bulletin-mini-btn"
                  onClick={handleGenerateAICompass}
                  disabled={isGeneratingAI}
                  title="Gemini AI ile bugünün canlı CIO Pusulasını şimdi üret ve buluta kaydet"
                >
                  <Sparkles size={11} className={isGeneratingAI ? 'spin' : ''} />
                  {isGeneratingAI ? 'Üretiliyor...' : 'AI Pusula Üret'}
                </button>
                {/* Date Archive Navigation */}
                <div className="compass-date-nav">
                  <button
                    type="button"
                    className="bulletin-icon-btn"
                    onClick={() => { setCompassDate(prev => shiftDateStr(prev, -1)); setIsEditingCompass(false); }}
                    title="Önceki günün pusulası"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <select
                    value={compassDate}
                    onChange={e => { setCompassDate(e.target.value); setIsEditingCompass(false); }}
                    className="compass-date-select mono"
                  >
                    {!savedCompassDates.includes(todayISO) && (
                      <option value={todayISO}>{todayISO} (Bugün)</option>
                    )}
                    {!savedCompassDates.includes(compassDate) && compassDate !== todayISO && (
                      <option value={compassDate}>{compassDate}</option>
                    )}
                    {savedCompassDates.map(d => (
                      <option key={d} value={d}>{d === todayISO ? `${d} (Bugün • CIO)` : `${d} (CIO)`}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="bulletin-icon-btn"
                    onClick={() => { setCompassDate(prev => shiftDateStr(prev, 1)); setIsEditingCompass(false); }}
                    disabled={compassDate >= todayISO}
                    title="Sonraki gün"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>

                {/* Toggle Editorial vs Live Auto when editorial exists */}
                {cloudEditorialForDate && (
                  <button
                    type="button"
                    className="bulletin-mini-btn"
                    onClick={() => setCompassSourcePref(p => (p === 'editorial' ? 'auto' : 'editorial'))}
                    title="CIO Editöryal metin ile Canlı Otomatik Sentez arasında geçiş yap"
                  >
                    <Zap size={11} />
                    {compassSourcePref === 'editorial' ? 'Canlı Sentez' : 'CIO Metni'}
                  </button>
                )}

                <button
                  type="button"
                  className="bulletin-mini-btn"
                  onClick={() => (isEditingCompass ? setIsEditingCompass(false) : startEditingCompass())}
                >
                  {isEditingCompass ? <X size={12} /> : <Edit3 size={12} />}
                  {isEditingCompass ? 'Vazgeç' : 'Düzenle'}
                </button>
              </div>
            </div>

            {isEditingCompass && editDraft ? (
              <form className="compass-edit-form no-print" onSubmit={handleSaveCompassEdit}>
                <label>
                  <span>Ana Manşet</span>
                  <input
                    type="text"
                    value={editDraft.editionTitle}
                    onChange={e => setEditDraft(p => ({ ...p, editionTitle: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <span>2 Cümlelik Çerçeve Özeti</span>
                  <textarea
                    rows={2}
                    value={editDraft.themeSummary}
                    onChange={e => setEditDraft(p => ({ ...p, themeSummary: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Etiketler (virgülle ayırın)</span>
                  <input
                    type="text"
                    value={editDraft.tagsText}
                    onChange={e => setEditDraft(p => ({ ...p, tagsText: e.target.value }))}
                  />
                </label>
                <label>
                  <span>🌍 Küresel Makro & Jeopolitik Görünüm</span>
                  <textarea
                    rows={5}
                    value={editDraft.globalSection}
                    onChange={e => setEditDraft(p => ({ ...p, globalSection: e.target.value }))}
                  />
                </label>
                <label>
                  <span>🇹🇷 Türkiye, BIST & Altın Kalkanı</span>
                  <textarea
                    rows={4}
                    value={editDraft.turkeySection}
                    onChange={e => setEditDraft(p => ({ ...p, turkeySection: e.target.value }))}
                  />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="bulletin-action-btn" onClick={() => setIsEditingCompass(false)}>İptal</button>
                  <button type="submit" className="bulletin-submit-btn" disabled={compassSaving}>
                    <Save size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
                    {compassSaving ? 'Kaydediliyor...' : 'Buluta Kaydet'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="compass-a4-body">
                {/* 1. Headline & Theme Framing */}
                <div className="compass-hero">
                  <div className="compass-hero-meta">
                    <span className="mono">{formatTRDateLong(compassDate)}</span>
                    <span>•</span>
                    <span>{activeCompass.regimeTag || marketRegime.label}</span>
                  </div>
                  <h2 className="compass-headline">{activeCompass.editionTitle}</h2>
                  <p className="compass-lead">{activeCompass.themeSummary}</p>
                  {Array.isArray(activeCompass.tags) && activeCompass.tags.length > 0 && (
                    <div className="compass-tags">
                      {activeCompass.tags.map((t, i) => (
                        <span key={i} className="compass-tag">#{t}</span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Global Macro & Geopolitics */}
                <div className="compass-section">
                  <h3 className="compass-section-title">
                    <Globe size={14} style={{ color: 'var(--cyan)' }} />
                    1. KÜRESEL MAKRO, MERKEZ BANKALARI & JEOPOLİTİK EKSEN
                  </h3>
                  {(activeCompass.globalSection || '').split(/\n\n+/).filter(Boolean).map((para, idx) => (
                    <p key={idx} className="compass-para">{para}</p>
                  ))}
                </div>

                {/* 3. Turkey, BIST & Gold Shield */}
                <div className="compass-section">
                  <h3 className="compass-section-title">
                    <ShieldCheck size={14} style={{ color: 'var(--gold)' }} />
                    2. TÜRKİYE, BIST 100 & ALTIN / KUR KALKANI
                  </h3>
                  {(activeCompass.turkeySection || '').split(/\n\n+/).filter(Boolean).map((para, idx) => (
                    <p key={idx} className="compass-para">{para}</p>
                  ))}
                </div>

                {/* 4. Cause -> Effect -> Asset Impact Matrix */}
                {Array.isArray(activeCompass.causalMatrix) && activeCompass.causalMatrix.length > 0 && (
                  <div className="compass-section">
                    <h3 className="compass-section-title">
                      <ArrowRight size={14} style={{ color: 'var(--purple)' }} />
                      3. NEDEN ➔ SONUÇ ➔ VARLIK ETKİSİ ZİNCİRİ
                    </h3>
                    <div className="compass-matrix">
                      <div className="compass-matrix-head">
                        <span>GELİŞME (NEDEN)</span>
                        <span>PİYASA MEKANİZMASI (SONUÇ)</span>
                        <span>PORTFÖY & STRATEJİ ETKİSİ</span>
                      </div>
                      {activeCompass.causalMatrix.map((row, idx) => (
                        <div key={idx} className={`compass-matrix-row ${row.direction || 'neutral'}`}>
                          <div className="compass-cell-cause">
                            <span className={`compass-dir-dot ${row.direction || 'neutral'}`} />
                            <strong>{row.cause}</strong>
                          </div>
                          <div className="compass-cell-effect">{row.effect}</div>
                          <div className="compass-cell-impact">{row.impact}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. Today's Investor Compass Rules */}
                {Array.isArray(activeCompass.compassRules) && activeCompass.compassRules.length > 0 && (
                  <div className="compass-rules-box">
                    <div className="compass-rules-head">
                      <Target size={14} style={{ color: 'var(--emerald)' }} />
                      <span>4. BUGÜNÜN YATIRIMCI PUSULASI — NE İZLENMELİ, NE YAPILMAMALI?</span>
                    </div>
                    <div className="compass-rules-list">
                      {activeCompass.compassRules.map((rule, idx) => (
                        <div key={idx} className="compass-rule-item">
                          <span className="compass-rule-num mono">{idx + 1}</span>
                          <div>
                            <div className="compass-rule-title">{rule.title}</div>
                            <div className="compass-rule-detail">{rule.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="compass-footer-disclaimer">
                  <span>Kaynak: {activeCompass.sourceLabel || 'CIO Editöryal Pusula'}</span>
                  <span>Kişisel Risk & Strateji Brifingi • Yatırım Tavsiyesi Değildir (YTD)</span>
                </div>
              </div>
            )}
          </article>

          {/* BLOCK B: PERSONAL PORTFOLIO X-RAY */}
          <section className="bulletin-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <Flame size={15} style={{ color: 'var(--gold)' }} />
                <span>PORTFÖYÜNÜZÜN BUGÜNKÜ RÖNTGENİ</span>
                <span className="bulletin-pill-muted">100% Kişisel</span>
              </div>
              <span className="bulletin-card-meta mono">
                {portfolioXRay.holdings.length} Pozisyon + Altın/Nakit
              </span>
            </div>

            {/* 4 Compact KPI Tiles */}
            <div className="bulletin-kpi-strip">
              <div className="bulletin-kpi-box">
                <span className="bulletin-kpi-lbl">TOPLAM PORTFÖY</span>
                <span className="bulletin-kpi-val mono">
                  {isUSD ? fmtMoney(portfolioXRay.totalValUSD, 'USD') : fmtMoney(portfolioXRay.totalValTRY, 'TRY')}
                </span>
                <span className="bulletin-kpi-sub mono">
                  {isUSD ? fmtMoney(portfolioXRay.totalValTRY, 'TRY') : fmtMoney(portfolioXRay.totalValUSD, 'USD')}
                </span>
              </div>

              <div className="bulletin-kpi-box">
                <span className="bulletin-kpi-lbl">GÜNLÜK KÂR / ZARAR</span>
                <span
                  className="bulletin-kpi-val mono"
                  style={{ color: portfolioXRay.dayPLTRY >= 0 ? 'var(--emerald)' : 'var(--red)' }}
                >
                  {isUSD ? fmtMoney(portfolioXRay.dayPLUSD, 'USD', true) : fmtMoney(portfolioXRay.dayPLTRY, 'TRY', true)}
                </span>
                <span
                  className="bulletin-kpi-sub mono"
                  style={{ color: portfolioXRay.dayPLPct >= 0 ? 'var(--emerald)' : 'var(--red)' }}
                >
                  {fmtPct(portfolioXRay.dayPLPct)} günlük değişim
                </span>
              </div>

              <div className="bulletin-kpi-box">
                <span className="bulletin-kpi-lbl">ALTIN & NAKİT KALKANI</span>
                <span className="bulletin-kpi-val mono" style={{ color: 'var(--gold)' }}>
                  %{portfolioXRay.shieldPct.toFixed(1)}
                </span>
                <span className="bulletin-kpi-sub mono">
                  {fmtMoney(portfolioXRay.shieldTRY, 'TRY')} likit zırh
                </span>
              </div>

              <div
                className="bulletin-kpi-box clickable"
                onClick={() => onOpenAlertsModal && onOpenAlertsModal()}
                title="Alarm Merkezini Aç"
              >
                <span className="bulletin-kpi-lbl">ALARM DURUMU</span>
                <span
                  className="bulletin-kpi-val mono"
                  style={{ color: triggeredAlerts.length > 0 ? 'var(--red)' : approachingAlerts.length > 0 ? 'var(--gold)' : 'var(--emerald)' }}
                >
                  {triggeredAlerts.length > 0 ? `${triggeredAlerts.length} TETİKLENDİ` : `${sortedAlerts.length} AKTİF`}
                </span>
                <span className="bulletin-kpi-sub">
                  {approachingAlerts.length > 0 ? `${approachingAlerts.length} eşiğe yakın` : 'Alarm merkezini aç →'}
                </span>
              </div>
            </div>

            {/* Top Gainers & Top Pressured Positions */}
            <div className="bulletin-movers-grid">
              <div className="bulletin-mover-col">
                <div className="bulletin-mover-head" style={{ color: 'var(--emerald)' }}>
                  <TrendingUp size={13} /> Günün Öne Çıkanları
                </div>
                {portfolioXRay.topGainers.length === 0 ? (
                  <div className="bulletin-empty-mini">Bugün artıda büyük pozisyon yok.</div>
                ) : (
                  portfolioXRay.topGainers.map(h => {
                    const cleanTk = (h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', '');
                    const hasThesis = Boolean(positionTheses && positionTheses[cleanTk]);
                    const hasAlert = sortedAlerts.some(a => a.ticker === cleanTk);
                    return (
                      <div
                        key={h.id || h.ticker}
                        className="bulletin-mover-row"
                        onClick={() => onSelectStock && onSelectStock(h.cleanTicker || h.ticker)}
                      >
                        <div className="bulletin-mover-left">
                          <span className="bulletin-ticker-chip">{cleanTk}</span>
                          {hasAlert && <Bell size={11} style={{ color: 'var(--gold)' }} title="Aktif alarm var" />}
                          {hasThesis && <BookOpen size={11} style={{ color: 'var(--cyan)' }} title="Yatırım tezi kayıtlı" />}
                        </div>
                        <div className="bulletin-mover-right mono">
                          <span className="bulletin-mover-price">
                            {h.quoteCurrency === 'USD' ? '$' : '₺'}{fmtPriceSmart(h.livePrice, 2)}
                          </span>
                          <span className="bulletin-chg-badge up">{fmtPct(h.changePct)}</span>
                          <span className="bulletin-mover-pl up">{fmtMoney(h.dayPLTRY, 'TRY', true)}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="bulletin-mover-col">
                <div className="bulletin-mover-head" style={{ color: 'var(--red)' }}>
                  <TrendingDown size={13} /> Baskı Altındakiler
                </div>
                {portfolioXRay.topLosers.length === 0 ? (
                  <div className="bulletin-empty-mini">Bugün ekside büyük pozisyon yok.</div>
                ) : (
                  portfolioXRay.topLosers.map(h => {
                    const cleanTk = (h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', '');
                    const hasThesis = Boolean(positionTheses && positionTheses[cleanTk]);
                    const hasAlert = sortedAlerts.some(a => a.ticker === cleanTk);
                    return (
                      <div
                        key={h.id || h.ticker}
                        className="bulletin-mover-row"
                        onClick={() => onSelectStock && onSelectStock(h.cleanTicker || h.ticker)}
                      >
                        <div className="bulletin-mover-left">
                          <span className="bulletin-ticker-chip">{cleanTk}</span>
                          {hasAlert && <Bell size={11} style={{ color: 'var(--gold)' }} title="Aktif alarm var" />}
                          {hasThesis && <BookOpen size={11} style={{ color: 'var(--cyan)' }} title="Yatırım tezi kayıtlı" />}
                        </div>
                        <div className="bulletin-mover-right mono">
                          <span className="bulletin-mover-price">
                            {h.quoteCurrency === 'USD' ? '$' : '₺'}{fmtPriceSmart(h.livePrice, 2)}
                          </span>
                          <span className="bulletin-chg-badge down">{fmtPct(h.changePct)}</span>
                          <span className="bulletin-mover-pl down">{fmtMoney(h.dayPLTRY, 'TRY', true)}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Compact Portfolio-Matched Headlines Strip */}
            {portfolioMatchedNews.length > 0 && (
              <div className="bulletin-port-news-strip">
                <div className="bulletin-port-news-head">
                  <Sparkles size={13} style={{ color: 'var(--cyan)' }} />
                  <span>PORTFÖYÜNÜZDEKİ HİSSELERLE EŞLEŞEN BAŞLIKLAR ({portfolioMatchedNews.length})</span>
                </div>
                <div className="bulletin-port-news-list">
                  {portfolioMatchedNews.map(item => (
                    <div key={item.id} className="bulletin-port-news-item">
                      <div className="bulletin-port-news-badges">
                        {item.portfolioMatches.map(tk => (
                          <button
                            key={tk}
                            type="button"
                            className="bulletin-match-badge"
                            onClick={() => onSelectStock && onSelectStock(tk)}
                          >
                            {tk}
                          </button>
                        ))}
                      </div>
                      <a
                        href={item.link || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bulletin-port-news-link"
                      >
                        {item.title}
                      </a>
                      <span className="bulletin-port-news-time">{formatRelativeTimeTr(item.timeMs || item.pubDate)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* ---------- RIGHT COLUMN (~35%): MARKETS + ALERTS + CALENDAR + JOURNAL ---------- */}
        <aside className="bulletin-col-side">
          {/* BLOCK C: COMPACT MULTI-ASSET MARKET BOARD */}
          <section className="bulletin-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <Globe size={15} style={{ color: 'var(--cyan)' }} />
                <span>CANLI PİYASA PANOSU</span>
              </div>
              <span className="bulletin-card-meta">4 Bölge</span>
            </div>

            <div className="bulletin-market-groups">
              {marketGroups.sections.map(sec => (
                <div key={sec.id} className="bulletin-market-group">
                  <div className="bulletin-market-group-title">{sec.title}</div>
                  <div className="bulletin-market-rows">
                    {sec.items.map(it => {
                      const isPos = it.invertColor ? it.chg <= 0 : it.chg >= 0;
                      return (
                        <div key={it.label} className="bulletin-market-row">
                          <span className="bulletin-market-name">{it.label}</span>
                          <div className="bulletin-market-vals mono">
                            <span className="bulletin-market-price">{it.price}</span>
                            <span className={`bulletin-chg-badge ${isPos ? 'up' : 'down'}`}>
                              {fmtPct(it.chg)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* BLOCK D: ACTIVE ALERTS & THRESHOLD RADAR */}
          <section className="bulletin-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <Bell size={15} style={{ color: triggeredAlerts.length > 0 ? 'var(--red)' : 'var(--gold)' }} />
                <span>AKTİF ALARM & EŞİK RADARI</span>
              </div>
              <button
                type="button"
                className="bulletin-mini-btn no-print"
                onClick={() => onOpenAlertsModal && onOpenAlertsModal()}
              >
                Yönet
              </button>
            </div>

            {sortedAlerts.length === 0 ? (
              <div className="bulletin-empty-mini">Henüz aktif fiyat veya iz süren stop alarmı yok.</div>
            ) : (
              <div className="bulletin-alerts-list">
                {sortedAlerts.map(a => {
                  const sym = a.currency === 'TRY' ? '₺' : '$';
                  const isApproaching = !a.isTriggered && !a.muted && Number(a.distancePct) >= 0 && Number(a.distancePct) <= 6;
                  const condText =
                    a.condition === 'trailing'
                      ? `İz Süren -%${a.trailPct}`
                      : a.condition === 'stop'
                        ? 'Stop-Loss'
                        : a.condition === 'above'
                          ? 'Hedef Kâr Al'
                          : 'Alım Desteği';
                  return (
                    <div
                      key={a.id}
                      className={`bulletin-alert-row ${a.isTriggered ? 'triggered' : isApproaching ? 'approaching' : ''} ${a.muted ? 'muted' : ''}`}
                      onClick={() => onSelectStock && onSelectStock(a.ticker)}
                    >
                      <div className="bulletin-alert-top">
                        <div className="bulletin-alert-left">
                          <span className="bulletin-ticker-chip">{a.ticker}</span>
                          <span className="bulletin-alert-cond">{condText}</span>
                        </div>
                        <span className={`bulletin-alert-status mono ${a.isTriggered ? 'trig' : isApproaching ? 'near' : 'safe'}`}>
                          {a.isTriggered
                            ? '🚨 TETİKLENDİ'
                            : a.muted
                              ? 'SESSİZ'
                              : `${Number(a.distancePct).toFixed(1)}% mesafe`}
                        </span>
                      </div>
                      <div className="bulletin-alert-prices mono">
                        <span>Canlı: <strong>{sym}{fmtPriceSmart(a.livePrice, 2)}</strong></span>
                        <span>Tetik: <strong>{sym}{fmtPriceSmart(a.triggerPrice, 2)}</strong></span>
                      </div>
                      {a.note && <div className="bulletin-alert-note">{a.note}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* BLOCK E: CATALYST CALENDAR */}
          <section className="bulletin-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <Calendar size={15} style={{ color: 'var(--purple)' }} />
                <span>KRİTİK TARİHLER & KATALİZÖRLER</span>
              </div>
              <button
                type="button"
                className="bulletin-mini-btn no-print"
                onClick={() => setShowAddCatalyst(v => !v)}
              >
                {showAddCatalyst ? <X size={12} /> : <Plus size={12} />}
                Ekle
              </button>
            </div>

            {showAddCatalyst && (
              <form className="bulletin-inline-form compact no-print" onSubmit={handleAddCustomCatalyst}>
                <div className="bulletin-inline-form-row">
                  <input
                    type="date"
                    value={newCatalyst.date}
                    onChange={e => setNewCatalyst(p => ({ ...p, date: e.target.value }))}
                    required
                  />
                  <select
                    value={newCatalyst.impact}
                    onChange={e => setNewCatalyst(p => ({ ...p, impact: e.target.value }))}
                  >
                    <option value="KRİTİK">Kritik</option>
                    <option value="YÜKSEK">Yüksek</option>
                    <option value="ORTA">Orta</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Olay başlığı (örn. Bilanço, Temettü, Karar)..."
                  value={newCatalyst.title}
                  onChange={e => setNewCatalyst(p => ({ ...p, title: e.target.value }))}
                  required
                />
                <input
                  type="text"
                  placeholder="Kısa not (opsiyonel)..."
                  value={newCatalyst.note}
                  onChange={e => setNewCatalyst(p => ({ ...p, note: e.target.value }))}
                />
                <button type="submit" className="bulletin-submit-btn">Takvime Ekle</button>
              </form>
            )}

            <div className="bulletin-catalyst-list">
              {upcomingCatalysts.slice(0, 7).map(c => {
                const badge =
                  c.daysLeft <= 0
                    ? { text: c.daysLeft === 0 ? 'BUGÜN' : 'DÜN', cls: 'today' }
                    : c.daysLeft === 1
                      ? { text: 'YARIN', cls: 'soon' }
                      : c.daysLeft <= 5
                        ? { text: `${c.daysLeft} GÜN`, cls: 'soon' }
                        : { text: `${c.daysLeft} GÜN`, cls: 'later' };

                return (
                  <div key={c.id} className="bulletin-catalyst-item">
                    <div className="bulletin-catalyst-top">
                      <span className={`bulletin-day-badge mono ${badge.cls}`}>{badge.text}</span>
                      <span className="bulletin-catalyst-date mono">{c.date}</span>
                      <span className={`bulletin-cat-impact ${c.impact === 'KRİTİK' ? 'crit' : ''}`}>
                        {c.category}
                      </span>
                      {c.isCustom && (
                        <button
                          type="button"
                          className="bulletin-icon-btn no-print"
                          style={{ marginLeft: 'auto' }}
                          onClick={() => saveCustomCatalysts(customCatalysts.filter(x => x.id !== c.id))}
                          title="Sil"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                    <div className="bulletin-catalyst-title">{c.title}</div>
                    {c.note && <div className="bulletin-catalyst-note">{c.note}</div>}
                  </div>
                );
              })}
            </div>
          </section>

          {/* BLOCK F: PERSISTENT CLOUD DAILY INVESTOR JOURNAL */}
          <section className="bulletin-card bulletin-journal-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <BookOpen size={15} style={{ color: 'var(--emerald)' }} />
                <span>YATIRIMCI GÜNLÜĞÜ & EYLEM LİSTESİ</span>
              </div>
              <span className={`bulletin-cloud-status ${cloudSaveState}`}>
                <Cloud size={11} />
                {cloudSaveState === 'saving' ? 'Kaydediliyor...' : cloudSaveState === 'offline' ? 'Yerel' : 'Bulut Aktif'}
              </span>
            </div>

            <div className="bulletin-journal-nav no-print">
              <button type="button" className="bulletin-icon-btn" onClick={() => setSelectedJournalDate(prev => shiftDateStr(prev, -1))} title="Önceki gün">
                <ChevronLeft size={14} />
              </button>
              <div className="bulletin-journal-date-center">
                <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>
                  {selectedJournalDate === todayISO ? `Bugün (${selectedJournalDate})` : selectedJournalDate}
                </span>
                {selectedJournalDate !== todayISO && (
                  <button type="button" className="bulletin-today-link" onClick={() => setSelectedJournalDate(todayISO)}>
                    Bugüne dön
                  </button>
                )}
              </div>
              <button
                type="button"
                className="bulletin-icon-btn"
                onClick={() => setSelectedJournalDate(prev => shiftDateStr(prev, 1))}
                disabled={selectedJournalDate >= todayISO}
                title="Sonraki gün"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {savedJournalDates.length > 0 && (
              <div className="bulletin-archive-row no-print">
                <span>Arşiv:</span>
                <select value={selectedJournalDate} onChange={e => setSelectedJournalDate(e.target.value)}>
                  {!savedJournalDates.includes(todayISO) && (
                    <option value={todayISO}>{todayISO} (Bugün)</option>
                  )}
                  {savedJournalDates.map(d => (
                    <option key={d} value={d}>{d === todayISO ? `${d} (Bugün)` : d}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="bulletin-mood-row no-print">
              {MOOD_OPTIONS.map(m => (
                <button
                  key={m.id}
                  type="button"
                  className={`bulletin-mood-btn ${currentJournal.mood === m.id ? 'active' : ''}`}
                  onClick={() => updateJournalEntry({ mood: m.id }, true)}
                  title={m.desc}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="bulletin-actions-checklist">
              <div className="bulletin-sub-label">GÜNÜN EYLEM / KONTROL LİSTESİ</div>
              {(currentJournal.actions || []).length === 0 ? (
                <div className="bulletin-empty-mini">
                  Örn: &quot;18 Aralık vade gününde piyasa emri verme&quot; gibi kurallar ekleyin.
                </div>
              ) : (
                <div className="bulletin-checklist-items">
                  {(currentJournal.actions || []).map(a => (
                    <div key={a.id} className={`bulletin-check-row ${a.done ? 'done' : ''}`}>
                      <button type="button" className="bulletin-check-toggle" onClick={() => toggleActionItem(a.id)}>
                        {a.done ? <CheckCircle2 size={14} style={{ color: 'var(--emerald)' }} /> : <Circle size={14} />}
                        <span>{a.text}</span>
                      </button>
                      <button
                        type="button"
                        className="bulletin-icon-btn no-print"
                        onClick={() => deleteActionItem(a.id)}
                        title="Sil"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form className="bulletin-check-add no-print" onSubmit={handleAddActionItem}>
                <input
                  type="text"
                  placeholder="+ Yeni eylem veya disiplin kuralı ekle..."
                  value={newActionText}
                  onChange={e => setNewActionText(e.target.value)}
                />
                <button type="submit" className="bulletin-mini-btn">Ekle</button>
              </form>
            </div>

            <div className="bulletin-note-area">
              <div className="bulletin-sub-label">GÜNLÜK PİYASA & KARAR NOTU</div>
              <textarea
                rows={4}
                placeholder="Bugün piyasalarda ne gördüm? Portföyümde neden bekledim veya neden işlem yaptım? (Otomatik buluta kaydedilir)"
                value={currentJournal.note || ''}
                onChange={e => updateJournalEntry({ note: e.target.value }, false)}
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
