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
  ShieldAlert,
  Calendar,
  Pin,
  PinOff,
  Plus,
  Trash2,
  ExternalLink,
  Search,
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
  AlertTriangle,
  MessageSquare,
  X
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

const isClickbaitQuestion = (title = '') => {
  const t = String(title || '').trim();
  if (!t) return false;
  if (/\?\s*$/.test(t) || t.includes('?')) return true;
  return (
    /\b(neden|niye|niçin)\s+(düşüyor|düştü|yükseliyor|yükseldi|geriledi|çakıldı|uçtu|ralli|değer\s+kaybetti|kazanıyor)\b/i.test(t) ||
    /^(why|how)\s+/i.test(t)
  );
};

const splitFactualSentences = (text = '') => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  return clean.split(/(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ0-9"“])/).map(s => s.trim()).filter(Boolean);
};

const getDisplayNewsCopy = (item) => {
  if (!item) return { headline: '', body: '' };
  const rawTitle = (item.title || '').trim();
  const rawSummary = (item.summary || '').trim();
  const isQ = Boolean(item.isQuestionTitle) || isClickbaitQuestion(rawTitle);

  if (isQ && rawSummary.length >= 25) {
    const parts = splitFactualSentences(rawSummary);
    const headline = parts[0] || rawSummary;
    const body = parts.slice(1).join(' ');
    return { headline, body: body || (headline !== rawSummary ? rawSummary : '') };
  }

  const cleanBody = rawSummary && rawSummary.toLowerCase() !== rawTitle.toLowerCase() ? rawSummary : '';
  return { headline: rawTitle, body: cleanBody };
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

// Portfolio ticker keyword matching for personal news relevance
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

// Baseline Macro & Portfolio Catalyst Calendar (auto-filters past events > 2 days old)
const DEFAULT_CATALYSTS = [
  {
    id: 'cat_mu_earnings_dec26',
    date: '2026-12-17',
    time: 'Kapanış Sonrası (TSİ 00:05)',
    title: 'Micron (MU) Q1 FY27 Bilançosu',
    category: 'BİLANÇO',
    impact: 'KRİTİK',
    tickers: ['MU', 'DRAM', 'NVDA'],
    note: 'HBM3E/HBM4 talebi ve DRAM fiyatlaması hem MU hem DRAM ETF yönünü belirleyecek.'
  },
  {
    id: 'cat_quad_witching_dec26',
    date: '2026-12-18',
    time: 'Tüm Gün / Son 1 Saat',
    title: 'ABD Quadruple Witching (Yılın Son 4\'lü Vade Sonu)',
    category: 'TÜREV',
    impact: 'KRİTİK',
    tickers: ['NVDA', 'AVGO', 'MU', 'BE'],
    note: 'NVDA ~3,6M opsiyon kontratı + yıl sonu endeks dengelemesi. Piyasa emrinden kaçın, kapanışı izle.'
  },
  {
    id: 'cat_us_christmas_dec26',
    date: '2026-12-24',
    time: 'Erken Kapanış (TSİ 21:00)',
    title: 'ABD Noel Arifesi Erken Kapanış & 25 Aralık Tatil',
    category: 'TATİL',
    impact: 'ORTA',
    tickers: [],
    note: 'Düşük hacimli yıl sonu "Santa Rally" penceresi başlangıcı.'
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
    note: 'ABD 10Y tahvil faizi, DXY ve ons altın yönü üzerinde yüksek etki.'
  },
  {
    id: 'cat_tcmb_ppk_jan27',
    date: '2027-01-21',
    time: 'TSİ 14:00',
    title: 'TCMB Ocak 2027 PPK Faiz Kararı',
    category: 'MAKRO TR',
    impact: 'KRİTİK',
    tickers: ['BIST100', 'BYDNR'],
    note: 'Yılın ilk Para Politikası Kurulu kararı ve 2027 para politikası yönlendirmesi.'
  },
  {
    id: 'cat_fomc_jan27',
    date: '2027-01-27',
    time: 'TSİ 22:00',
    title: 'Fed FOMC Ocak 2027 Faiz Kararı & Basın Toplantısı',
    category: 'MAKRO ABD',
    impact: 'KRİTİK',
    tickers: ['NVDA', 'AVGO', 'MU', 'BE', 'BTC'],
    note: '2027 yılının ilk Fed toplantısı; likidite ve faiz rehberliği.'
  }
];

const MOOD_OPTIONS = [
  { id: 'calm', label: '🟢 Sakin & Disiplinli', color: 'var(--emerald)', desc: 'Plana sadık kal, veriye göre hareket et.' },
  { id: 'cautious', label: '🟡 Temkinli İzleme', color: 'var(--gold)', desc: 'Yüksek volatilite — acele emir yok, kapanışları bekle.' },
  { id: 'hands_off', label: '🔴 İşlem Yapma Modu', color: 'var(--red)', desc: 'Duygusal baskı / gürültü yüksek. Bugün sadece gözlem.' }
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

  // Edition Mode: auto-select morning before 15:00, evening after 15:00
  const [editionMode, setEditionMode] = useState(() => (new Date().getHours() < 15 ? 'morning' : 'evening'));
  const [copiedMd, setCopiedMd] = useState(false);

  // --- LIVE NEWS STATE ---
  const [liveNewsList, setLiveNewsList] = useState([]);
  const [isRefreshingNews, setIsRefreshingNews] = useState(false);
  const [newsFilter, setNewsFilter] = useState('ALL'); // 'ALL' | 'PINNED' | 'PORTFOLIO' | 'TR' | 'GLOBAL' | 'MACRO'
  const [newsSearch, setNewsSearch] = useState('');
  const [showAddNewsForm, setShowAddNewsForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [customNewsForm, setCustomNewsForm] = useState({
    title: '',
    summary: '',
    bucket: 'bist30',
    sentiment: 'neutral',
    tickers: ''
  });

  const [pinnedNews, setPinnedNews] = useState(() => {
    try {
      const raw = localStorage.getItem('bloomberg_bulletin_pinned_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const persistPinnedNews = useCallback((nextList) => {
    setPinnedNews(nextList);
    try {
      localStorage.setItem('bloomberg_bulletin_pinned_v1', JSON.stringify(nextList));
    } catch {}
  }, []);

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

  // --- CLOUD DAILY INVESTOR JOURNAL (FIRESTORE `daily_bulletins`) ---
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
  const [cloudSaveState, setCloudSaveState] = useState('synced'); // 'synced' | 'saving' | 'offline'
  const saveTimerRef = useRef(null);

  // Subscribe to Firestore `daily_bulletins` collection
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

  const shiftJournalDate = (delta) => {
    try {
      const [y, m, d] = selectedJournalDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      dt.setDate(dt.getDate() + delta);
      const nextISO = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      setSelectedJournalDate(nextISO);
    } catch {}
  };

  // --- FETCH LIVE NEWS ---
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
    if (showToast) showToast('Günlük bülten verileri ve canlı haberler güncellendi.', '📰');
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

    // Include XAUT in Gold & Defensive Shield calculation
    const xautValTRY = holdings
      .filter(h => (h.ticker || '').toUpperCase().startsWith('XAUT'))
      .reduce((acc, h) => acc + (Number(h.valTRY) || 0), 0);
    const shieldTRY = (Number(portfolioSummary?.totalLiquidTRY) || 0) + xautValTRY;
    const shieldPct = totalValTRY > 0 ? (shieldTRY / totalValTRY) * 100 : 0;

    // Sort by daily % change (exclude dust < ₺250 so movers are meaningful)
    const significant = holdings.filter(h => (Number(h.valTRY) || 0) >= 250);
    const sortedByDay = [...significant].sort((a, b) => (Number(b.changePct) || 0) - (Number(a.changePct) || 0));
    const topGainers = sortedByDay.filter(h => (Number(h.changePct) || 0) > 0).slice(0, 3);
    const topLosers = [...sortedByDay].reverse().filter(h => (Number(h.changePct) || 0) < 0).slice(0, 3);

    // Biggest TRY impact today
    const biggestPosImpact = [...significant].sort((a, b) => (Number(b.dayPLTRY) || 0) - (Number(a.dayPLTRY) || 0))[0] || null;
    const biggestNegImpact = [...significant].sort((a, b) => (Number(a.dayPLTRY) || 0) - (Number(b.dayPLTRY) || 0))[0] || null;

    // Ticker set for matching personal news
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

  // --- PORTFOLIO-MATCHED NEWS ENGINE ---
  const matchNewsToPortfolio = useCallback((item) => {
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

    return Array.from(matched);
  }, [portfolioXRay.tickerSet]);

  const enrichedNews = useMemo(() => {
    const pinnedIds = new Set(pinnedNews.map(p => p.id));
    const pinnedTitles = new Set(pinnedNews.map(p => p.title));
    const merged = [...pinnedNews];

    liveNewsList.forEach(item => {
      if (!pinnedIds.has(item.id) && !pinnedTitles.has(item.title)) {
        merged.push(item);
      }
    });

    return merged.map(item => ({
      ...item,
      isPinned: pinnedIds.has(item.id) || pinnedTitles.has(item.title),
      portfolioMatches: matchNewsToPortfolio(item)
    }));
  }, [liveNewsList, pinnedNews, matchNewsToPortfolio]);

  const portfolioMatchedNews = useMemo(
    () => enrichedNews.filter(n => n.portfolioMatches.length > 0).slice(0, 5),
    [enrichedNews]
  );

  const filteredNews = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return enrichedNews.filter(item => {
      if (newsFilter === 'PINNED' && !item.isPinned) return false;
      if (newsFilter === 'PORTFOLIO' && item.portfolioMatches.length === 0) return false;
      if (newsFilter === 'TR' && item.region !== 'TR') return false;
      if (newsFilter === 'GLOBAL' && item.region === 'TR') return false;
      if (newsFilter === 'MACRO' && item.broadcastBucket !== 'tr_macro' && item.broadcastBucket !== 'us_politics') return false;

      if (q) {
        const hay = `${item.title || ''} ${item.summary || ''} ${item.source || ''} ${(item.tickers || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).slice(0, 28);
  }, [enrichedNews, newsFilter, newsSearch]);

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

  // --- EXECUTIVE 3-BULLET TL;DR ---
  const executiveBullets = useMemo(() => {
    const { spx, ndx, vix, us10y, bist100, usdTryQ, effectiveGram, gramChg, nikkei, kospi } = marketGroups.raw;
    const isUSD = currentCurrency === 'USD';

    // 1. Global & Asia
    const asiaAvg = ((Number(nikkei.changePct) || 0) + (Number(kospi.changePct) || 0)) / 2;
    const globalText =
      editionMode === 'morning'
        ? `ABD kapanışı S&P 500 ${fmtPct(spx.changePct)} / Nasdaq ${fmtPct(ndx.changePct)}; sabah Asya'da Nikkei ${fmtPct(nikkei.changePct)}, KOSPI ${fmtPct(kospi.changePct)} (${asiaAvg >= 0 ? 'pozitif' : 'satıcılı'}). VIX ${fmtPriceSmart(vix.price, 2)}, ABD 10Y %${fmtPriceSmart(us10y.price, 2)}.`
        : `Küresel cephede S&P 500 ${fmtPct(spx.changePct)}, Nasdaq ${fmtPct(ndx.changePct)} seyrediyor. ABD 10Y tahvil %${fmtPriceSmart(us10y.price, 2)}, VIX ${fmtPriceSmart(vix.price, 2)} seviyesinde fiyatlanıyor.`;

    // 2. Turkey & Shield
    const trText = `BIST 100 ${fmtPriceSmart(bist100.price, 0)} (${fmtPct(bist100.changePct)}), USD/TRY ₺${fmtPriceSmart(usdtry || usdTryQ.price, 2)} (${fmtPct(usdTryQ.changePct)}). Gram Altın ₺${fmtPriceSmart(effectiveGram, 0)} (${fmtPct(gramChg)}) ile portföy kalkanınızı (%${portfolioXRay.shieldPct.toFixed(1)}) dengeliyor.`;

    // 3. Personal Portfolio Pulse
    const plStr = isUSD ? fmtMoney(portfolioXRay.dayPLUSD, 'USD', true) : fmtMoney(portfolioXRay.dayPLTRY, 'TRY', true);
    const moverNote = portfolioXRay.biggestPosImpact && Number(portfolioXRay.biggestPosImpact.dayPLTRY) > 0
      ? `En güçlü destek ${portfolioXRay.biggestPosImpact.ticker} (${fmtPct(portfolioXRay.biggestPosImpact.changePct)})`
      : 'Bugün pozitif ayrışan ağırlıklı pozisyon sınırlı';
    const dragNote = portfolioXRay.biggestNegImpact && Number(portfolioXRay.biggestNegImpact.dayPLTRY) < 0
      ? `baskı kaynağı ${portfolioXRay.biggestNegImpact.ticker} (${fmtPct(portfolioXRay.biggestNegImpact.changePct)})`
      : 'belirgin negatif baskı yok';
    const alertNote = triggeredAlerts.length > 0
      ? ` 🚨 ${triggeredAlerts.length} alarm tetiklenmiş durumda!`
      : approachingAlerts.length > 0
        ? ` ⚠️ ${approachingAlerts.length} alarm eşiğe yaklaşıyor (${approachingAlerts[0].ticker}).`
        : ' Tüm alarmlar güvenli bölgede.';

    const portText = `Portföyünüz bugün ${plStr} (${fmtPct(portfolioXRay.dayPLPct)}). ${moverNote}; ${dragNote}.${alertNote}`;

    return [
      { id: 'global', icon: Globe, label: 'KÜRESEL & MAKRO', color: 'var(--cyan)', text: globalText },
      { id: 'tr', icon: ShieldCheck, label: 'BIST & ALTIN KALKANI', color: 'var(--gold)', text: trText },
      { id: 'port', icon: Activity, label: 'PORTFÖYÜNÜZÜN NABZI', color: portfolioXRay.dayPLTRY >= 0 ? 'var(--emerald)' : 'var(--red)', text: portText }
    ];
  }, [marketGroups, editionMode, currentCurrency, usdtry, portfolioXRay, triggeredAlerts, approachingAlerts]);

  // --- NEWS HANDLERS ---
  const togglePinNews = (item) => {
    const exists = pinnedNews.some(p => p.id === item.id || p.title === item.title);
    if (exists) {
      persistPinnedNews(pinnedNews.filter(p => p.id !== item.id && p.title !== item.title));
    } else {
      persistPinnedNews([{ ...item, pinnedAt: Date.now() }, ...pinnedNews].slice(0, 12));
    }
  };

  const saveNewsComment = (item, commentText) => {
    const exists = pinnedNews.some(p => p.id === item.id || p.title === item.title);
    if (exists) {
      persistPinnedNews(pinnedNews.map(p => (p.id === item.id || p.title === item.title ? { ...p, personalNote: commentText } : p)));
    } else {
      persistPinnedNews([{ ...item, personalNote: commentText, pinnedAt: Date.now() }, ...pinnedNews].slice(0, 12));
    }
    setEditingNoteId(null);
  };

  const handleAddCustomNews = (e) => {
    e.preventDefault();
    const title = customNewsForm.title.trim();
    if (!title) return;
    const isTR = customNewsForm.bucket === 'bist30' || customNewsForm.bucket === 'tr_macro';
    const tickers = customNewsForm.tickers
      .split(/[\s,;]+/)
      .map(s => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 5);

    const newItem = {
      id: `custom_${Date.now()}`,
      title,
      summary: customNewsForm.summary.trim(),
      source: 'Kişisel Not',
      pubDate: new Date().toUTCString(),
      timeMs: Date.now(),
      region: isTR ? 'TR' : 'GLOBAL',
      broadcastBucket: customNewsForm.bucket,
      tag: isTR ? 'BIST & TR' : 'Global & ABD',
      sentiment: customNewsForm.sentiment,
      tickers,
      isCustom: true
    };
    persistPinnedNews([newItem, ...pinnedNews].slice(0, 12));
    setCustomNewsForm({ title: '', summary: '', bucket: customNewsForm.bucket, sentiment: 'neutral', tickers: '' });
    setShowAddNewsForm(false);
    if (showToast) showToast('Özel gündem maddesi bültene eklendi.', '📌');
  };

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

  // --- MARKDOWN EXPORT ---
  const handleCopyMarkdown = () => {
    const lines = [
      `# 📰 Günlük Piyasa & Portföy Bülteni — ${formatTRDateLong(todayISO)}`,
      `**Edisyon:** ${editionMode === 'morning' ? '🌅 Sabah Açılış' : '🌇 Akşam Kapanış'} | **Rejim:** ${marketRegime.label}`,
      '',
      '## 3 Maddede Günün Özeti',
      ...executiveBullets.map(b => `- **${b.label}:** ${b.text}`),
      '',
      '## Portföy Özeti',
      `- **Toplam Değer:** ${fmtMoney(portfolioXRay.totalValTRY, 'TRY')} (${fmtMoney(portfolioXRay.totalValUSD, 'USD')})`,
      `- **Günlük K/Z:** ${fmtMoney(portfolioXRay.dayPLTRY, 'TRY', true)} (${fmtPct(portfolioXRay.dayPLPct)})`,
      `- **Altın & Nakit Kalkanı:** ${fmtMoney(portfolioXRay.shieldTRY, 'TRY')} (%${portfolioXRay.shieldPct.toFixed(1)})`,
      '',
      '## Aktif Alarmlar',
      ...(sortedAlerts.length > 0
        ? sortedAlerts.map(a => `- **${a.ticker}** (${a.condition}): Hedef ${a.currency === 'TRY' ? '₺' : '$'}${Number(a.triggerPrice).toFixed(2)} | Canlı ${Number(a.livePrice).toFixed(2)} ${a.isTriggered ? '🚨 TETİKLENDİ' : `(${Number(a.distancePct).toFixed(1)}% mesafe)`}`)
        : ['- Aktif alarm yok']),
      '',
      '## Günlük Yatırımcı Notu',
      currentJournal.note?.trim() ? currentJournal.note.trim() : '_Not eklenmedi._',
      ...(currentJournal.actions?.length
        ? ['', '### Eylem Listesi', ...currentJournal.actions.map(a => `- [${a.done ? 'x' : ' '}] ${a.text}`)]
        : [])
    ];

    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopiedMd(true);
      if (showToast) showToast('Günlük bülten Markdown olarak panoya kopyalandı!', '📋');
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
            {editionMode === 'morning'
              ? 'Sabah Açılış Brifingi — Küresel kapanışlar, Asya açılışı, portföyünüzdeki alarmlar ve günün kritik gündemi.'
              : 'Akşam Kapanış Özeti — BIST kapanışı, ABD seansı, günlük portföy performansı ve yarının hazırlık notları.'}
          </p>
        </div>

        <div className="bulletin-masthead-right">
          {/* Dynamic Market Regime Pill */}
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

          {/* Utility Buttons */}
          <div className="bulletin-actions no-print">
            <button
              type="button"
              className="bulletin-action-btn"
              onClick={handleFullRefresh}
              disabled={isUpdatingMarket || isRefreshingNews}
              title="Canlı piyasa verilerini ve haber akışını yenile"
            >
              <RefreshCw size={13} className={isUpdatingMarket || isRefreshingNews ? 'spin' : ''} />
              Yenile
            </button>
            <button
              type="button"
              className="bulletin-action-btn"
              onClick={handleCopyMarkdown}
              title="Bülteni Markdown formatında kopyala"
            >
              {copiedMd ? <Check size={13} style={{ color: 'var(--emerald)' }} /> : <Copy size={13} />}
              {copiedMd ? 'Kopyalandı' : 'Markdown'}
            </button>
            <button
              type="button"
              className="bulletin-action-btn"
              onClick={() => window.print()}
              title="Bülteni yazdır veya PDF olarak kaydet"
            >
              <Printer size={13} />
              PDF / Yazdır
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
        {/* ---------- LEFT COLUMN (~65%): PORTFOLIO X-RAY + NEWS DESK ---------- */}
        <div className="bulletin-col-main">
          {/* BLOCK A: PERSONAL PORTFOLIO X-RAY */}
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

            {/* Portfolio-Matched Live Headlines Strip */}
            {portfolioMatchedNews.length > 0 && (
              <div className="bulletin-port-news-strip">
                <div className="bulletin-port-news-head">
                  <Sparkles size={13} style={{ color: 'var(--cyan)' }} />
                  <span>PORTFÖYÜNÜZDEKİ HİSSELERLE İLGİLİ CANLI BAŞLIKLAR ({portfolioMatchedNews.length})</span>
                </div>
                <div className="bulletin-port-news-list">
                  {portfolioMatchedNews.map(item => {
                    const copy = getDisplayNewsCopy(item);
                    return (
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
                          {copy.headline}
                        </a>
                        <span className="bulletin-port-news-time">{formatRelativeTimeTr(item.timeMs || item.pubDate)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* BLOCK B: LIVE NEWS DESK */}
          <section className="bulletin-card">
            <div className="bulletin-card-header">
              <div className="bulletin-card-title">
                <Newspaper size={15} style={{ color: 'var(--cyan)' }} />
                <span>GÜNÜN GÜNDEMİ & CANLI HABER MASASI</span>
              </div>
              <div className="bulletin-news-controls no-print">
                <button
                  type="button"
                  className="bulletin-mini-btn"
                  onClick={() => setShowAddNewsForm(v => !v)}
                >
                  {showAddNewsForm ? <X size={12} /> : <Plus size={12} />}
                  {showAddNewsForm ? 'Kapat' : 'Not / Haber Ekle'}
                </button>
              </div>
            </div>

            {/* Filter Chips + Search */}
            <div className="bulletin-filter-bar no-print">
              <div className="bulletin-filter-chips">
                {[
                  { id: 'ALL', label: `Tümü (${enrichedNews.length})` },
                  { id: 'PORTFOLIO', label: `🎯 Portföyüm (${portfolioMatchedNews.length})` },
                  { id: 'PINNED', label: `📌 Sabitlenen (${pinnedNews.length})` },
                  { id: 'TR', label: '🇹🇷 Türkiye / BIST' },
                  { id: 'GLOBAL', label: '🇺🇸 ABD & Global' },
                  { id: 'MACRO', label: '🏛️ Makro & Faiz' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    className={`bulletin-filter-chip ${newsFilter === f.id ? 'active' : ''}`}
                    onClick={() => setNewsFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="bulletin-search-box">
                <Search size={13} />
                <input
                  type="text"
                  placeholder="Haber veya hisse ara..."
                  value={newsSearch}
                  onChange={e => setNewsSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Optional Custom News Form */}
            {showAddNewsForm && (
              <form className="bulletin-inline-form no-print" onSubmit={handleAddCustomNews}>
                <input
                  type="text"
                  placeholder="Başlık (örn. TCMB likidite adımı veya şirket KAP haberi)..."
                  value={customNewsForm.title}
                  onChange={e => setCustomNewsForm(p => ({ ...p, title: e.target.value }))}
                  required
                />
                <input
                  type="text"
                  placeholder="Kısa özet veya kendi yorumunuz (opsiyonel)..."
                  value={customNewsForm.summary}
                  onChange={e => setCustomNewsForm(p => ({ ...p, summary: e.target.value }))}
                />
                <div className="bulletin-inline-form-row">
                  <select
                    value={customNewsForm.bucket}
                    onChange={e => setCustomNewsForm(p => ({ ...p, bucket: e.target.value }))}
                  >
                    <option value="bist30">🇹🇷 BIST & Şirketler</option>
                    <option value="tr_macro">🏛️ TR Makro & TCMB</option>
                    <option value="us_politics">🇺🇸 ABD Makro & Fed</option>
                    <option value="global_stocks">💻 Global Hisse & AI</option>
                  </select>
                  <select
                    value={customNewsForm.sentiment}
                    onChange={e => setCustomNewsForm(p => ({ ...p, sentiment: e.target.value }))}
                  >
                    <option value="bull">▲ Pozitif</option>
                    <option value="neutral">⚡ İzleme</option>
                    <option value="bear">▼ Baskı / Risk</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Hisseler (örn. NVDA, BYDNR)"
                    value={customNewsForm.tickers}
                    onChange={e => setCustomNewsForm(p => ({ ...p, tickers: e.target.value }))}
                  />
                  <button type="submit" className="bulletin-submit-btn">Kaydet & Sabitle</button>
                </div>
              </form>
            )}

            {/* News List */}
            <div className="bulletin-news-feed">
              {isRefreshingNews && liveNewsList.length === 0 ? (
                <div className="bulletin-empty-state">Canlı piyasa haber akışı yükleniyor...</div>
              ) : filteredNews.length === 0 ? (
                <div className="bulletin-empty-state">Bu filtreye uyan haber bulunamadı.</div>
              ) : (
                filteredNews.map(item => {
                  const copy = getDisplayNewsCopy(item);
                  const sent = item.sentiment === 'bull'
                    ? { label: '▲ POZİTİF', cls: 'bull' }
                    : item.sentiment === 'bear'
                      ? { label: '▼ BASKI', cls: 'bear' }
                      : { label: '⚡ İZLEME', cls: 'neutral' };
                  const isEditingThis = editingNoteId === item.id;

                  return (
                    <article
                      key={item.id}
                      className={`bulletin-news-item ${item.isPinned ? 'pinned' : ''} ${item.portfolioMatches.length > 0 ? 'port-match' : ''}`}
                    >
                      <div className="bulletin-news-top">
                        <div className="bulletin-news-meta">
                          <span className={`bulletin-sent-tag ${sent.cls}`}>{sent.label}</span>
                          <span className="bulletin-source-tag">{item.source || 'Piyasa'}</span>
                          {item.tag && <span className="bulletin-cat-tag">{item.tag}</span>}
                          <span className="bulletin-time-tag">{formatRelativeTimeTr(item.timeMs || item.pubDate)}</span>
                        </div>
                        <div className="bulletin-news-item-actions no-print">
                          <button
                            type="button"
                            className={`bulletin-icon-btn ${item.personalNote ? 'has-note' : ''}`}
                            onClick={() => setEditingNoteId(isEditingThis ? null : item.id)}
                            title="Bu habere kişisel not ekle"
                          >
                            <MessageSquare size={13} />
                          </button>
                          <button
                            type="button"
                            className={`bulletin-icon-btn ${item.isPinned ? 'active' : ''}`}
                            onClick={() => togglePinNews(item)}
                            title={item.isPinned ? 'Sabitlemeyi kaldır' : 'Bültene sabitle'}
                          >
                            {item.isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                          </button>
                          {item.link && (
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bulletin-icon-btn"
                              title="Kaynağa git"
                            >
                              <ExternalLink size={13} />
                            </a>
                          )}
                        </div>
                      </div>

                      <h3 className="bulletin-news-headline">
                        {item.link ? (
                          <a href={item.link} target="_blank" rel="noopener noreferrer">{copy.headline}</a>
                        ) : (
                          copy.headline
                        )}
                      </h3>

                      {copy.body && <p className="bulletin-news-summary">{copy.body}</p>}

                      {/* Personal Comment Display or Editor */}
                      {item.personalNote && !isEditingThis && (
                        <div className="bulletin-personal-note">
                          <strong>✍️ Notum:</strong> {item.personalNote}
                        </div>
                      )}
                      {isEditingThis && (
                        <div className="bulletin-note-editor no-print">
                          <input
                            type="text"
                            defaultValue={item.personalNote || ''}
                            placeholder="Bu haber portföyüm için ne anlama geliyor? (Enter ile kaydet)"
                            autoFocus
                            onKeyDown={e => {
                              if (e.key === 'Enter') saveNewsComment(item, e.target.value.trim());
                              if (e.key === 'Escape') setEditingNoteId(null);
                            }}
                          />
                        </div>
                      )}

                      {/* Tickers */}
                      {((item.portfolioMatches && item.portfolioMatches.length > 0) || (item.tickers && item.tickers.length > 0)) && (
                        <div className="bulletin-news-tickers">
                          {item.portfolioMatches.map(tk => (
                            <button
                              key={`pm-${tk}`}
                              type="button"
                              className="bulletin-match-badge"
                              onClick={() => onSelectStock && onSelectStock(tk)}
                            >
                              ★ {tk}
                            </button>
                          ))}
                          {(item.tickers || [])
                            .filter(tk => !item.portfolioMatches.includes(String(tk).toUpperCase().replace('.IS', '')))
                            .slice(0, 4)
                            .map(tk => (
                              <button
                                key={`tk-${tk}`}
                                type="button"
                                className="bulletin-ticker-pill"
                                onClick={() => onSelectStock && onSelectStock(tk)}
                              >
                                {tk}
                              </button>
                            ))}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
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
              <div className="bulletin-empty-mini">
                Henüz aktif fiyat veya iz süren stop alarmı yok.
              </div>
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

            {/* Date Navigator */}
            <div className="bulletin-journal-nav no-print">
              <button type="button" className="bulletin-icon-btn" onClick={() => shiftJournalDate(-1)} title="Önceki gün">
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
                onClick={() => shiftJournalDate(1)}
                disabled={selectedJournalDate >= todayISO}
                title="Sonraki gün"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {savedJournalDates.length > 0 && (
              <div className="bulletin-archive-row no-print">
                <span>Arşiv:</span>
                <select
                  value={selectedJournalDate}
                  onChange={e => setSelectedJournalDate(e.target.value)}
                >
                  {!savedJournalDates.includes(todayISO) && (
                    <option value={todayISO}>{todayISO} (Bugün)</option>
                  )}
                  {savedJournalDates.map(d => (
                    <option key={d} value={d}>{d === todayISO ? `${d} (Bugün)` : d}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Investor Discipline Mood */}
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

            {/* Action Checklist */}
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

            {/* Free-form Investor Note */}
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
