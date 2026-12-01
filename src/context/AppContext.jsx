import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { db } from '../firebase';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  updateDoc
} from 'firebase/firestore';
import benchmarkData from '../data/benchmarkData.json';

const AppContext = createContext();

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};

// Normalized ticker map for BIST, US, and Cryptos
const TICKER_MAP = {
  'BYDNR': 'BYDNR.IS',
  'BYDNR.IS': 'BYDNR.IS',
  'TUPRS': 'TUPRS.IS',
  'TUPRS.IS': 'TUPRS.IS',
  'SPCX': 'SPCX',
  'DRAM': 'DRAM',
  'ETH-USD': 'ETH-USD',
  'ETHUSD': 'ETH-USD',
  'ETH': 'ETH-USD',
  'BTC-USD': 'BTC-USD',
  'BTCUSD': 'BTC-USD',
  'BTC': 'BTC-USD',
  'XAUT-USD': 'XAUT-USD',
  'XAUTUSD': 'XAUT-USD',
  'XAUT': 'XAUT-USD',
  'XAUT-usd': 'XAUT-USD',
  'LDO': 'LDO-USD',
  'LDO-USD': 'LDO-USD',
  'LDOUSD': 'LDO-USD',
  'BIO-USD': 'BIO34812-USD',
  'BIO': 'BIO34812-USD',
  'BIOUSD': 'BIO34812-USD',
  'SUI': 'SUI20947-USD',
  'SUI-USD': 'SUI20947-USD',
  'SUIUSD': 'SUI20947-USD',
  'OP': 'OP-USD',
  'OP-USD': 'OP-USD',
  'OPUSD': 'OP-USD',
  'ARKM': 'ARKM-USD',
  'ARKM-USD': 'ARKM-USD',
  'ARKMUSD': 'ARKM-USD',
  'DOGE': 'DOGE-USD',
  'DOGE-USD': 'DOGE-USD',
  'DOGEUSD': 'DOGE-USD',
  'SOL': 'SOL-USD',
  'SOL-USD': 'SOL-USD',
  'SOLUSD': 'SOL-USD',
  'AVAX': 'AVAX-USD',
  'AVAX-USD': 'AVAX-USD',
  'AVAXUSD': 'AVAX-USD',
  'XRP': 'XRP-USD',
  'XRP-USD': 'XRP-USD',
  'XRPUSD': 'XRP-USD',
  'LINK': 'LINK-USD',
  'LINK-USD': 'LINK-USD',
  'LINKUSD': 'LINK-USD',
  'BNB': 'BNB-USD',
  'BNB-USD': 'BNB-USD',
  'BNBUSD': 'BNB-USD',
  'ABBV': 'ABBV',
  'TSM': 'TSM',
  'NVDA': 'NVDA',
  'XOM': 'XOM',
  'VRT': 'VRT',
  'ALAB': 'ALAB',
  'CAMT': 'CAMT',
  'MRVL': 'MRVL',
  'POET': 'POET',
  // Major Indices
  'SPX': '^GSPC',
  'SP500': '^GSPC',
  'NDX': '^IXIC',
  'NASDAQ': '^IXIC',
  'DJI': '^DJI',
  'DOW': '^DJI',
  'RUT': '^RUT',
  'R2000': '^RUT',
  'RUSSELL': '^RUT',
  'XU100': 'XU100.IS',
  'BIST100': 'XU100.IS',
  'XU030': 'XU030.IS',
  'BIST30': 'XU030.IS',
  'N225': '^N225',
  'NIKKEI': '^N225',
  'KS11': '^KS11',
  'KOSPI': '^KS11',
  'HSI': '^HSI',
  'HANGSENG': '^HSI',
  'TWII': '^TWII',
  'TAIEX': '^TWII'
};

// Known crypto tickers to ensure classification consistency
export const KNOWN_CRYPTO_SET = new Set([
  'BTC', 'BTC-USD', 'BTCUSD', 'ETH', 'ETH-USD', 'ETHUSD', 'LDO', 'LDO-USD', 'LDOUSD',
  'BIO', 'BIO-USD', 'BIOUSD', 'BIO34812-USD', 'SUI', 'SUI-USD', 'SUIUSD', 'SUI20947-USD',
  'OP', 'OP-USD', 'OPUSD', 'ARKM', 'ARKM-USD', 'ARKMUSD', 'DOGE', 'DOGE-USD', 'DOGEUSD',
  'SOL', 'SOL-USD', 'SOLUSD', 'AVAX', 'AVAX-USD', 'AVAXUSD', 'XRP', 'XRP-USD', 'XRPUSD',
  'LINK', 'LINK-USD', 'LINKUSD', 'BNB', 'BNB-USD', 'BNBUSD'
]);

// Initial quotes fallback so portfolio calculation is instant without cold-start delay
const DEFAULT_INITIAL_QUOTES = {
  'USDTRY=X': { symbol: 'USDTRY=X', price: 49.33, currency: 'TRY', changePct: 0.13 },
  'GC=F': { symbol: 'GC=F', price: 4194.50, currency: 'USD', changePct: -0.52 },
  'SI=F': { symbol: 'SI=F', price: 60.55, currency: 'USD', changePct: -0.81 },
  'BZ=F': { symbol: 'BZ=F', price: 106.87, currency: 'USD', changePct: 2.05 },
  'CL=F': { symbol: 'CL=F', price: 94.03, currency: 'USD', changePct: 2.37 },
  'DX-Y.NYB': { symbol: 'DX-Y.NYB', price: 102.57, currency: 'USD', changePct: 0.35 },
  '^TNX': { symbol: '^TNX', price: 5.24, currency: 'USD', changePct: -0.08 },
  '2YY=F': { symbol: '2YY=F', price: 4.42, currency: 'USD', changePct: -2.77 },
  '^VIX': { symbol: '^VIX', price: 15.21, currency: 'USD', changePct: 2.49 },
  'BYDNR.IS': { symbol: 'BYDNR.IS', price: 23.28, currency: 'TRY', changePct: -2.18, previousClose: 23.80 },
  'BYDNR': { symbol: 'BYDNR', price: 23.28, currency: 'TRY', changePct: -2.18, previousClose: 23.80 },
  'SPCX': { symbol: 'SPCX', price: 163.84, currency: 'USD', changePct: 2.04, previousClose: 160.56 },
  'DRAM': { symbol: 'DRAM', price: 54.70, currency: 'USD', changePct: -4.35 },
  'ETH-USD': { symbol: 'ETH-USD', price: 2509.07, currency: 'USD', changePct: -1.04 },
  'ETHUSDT': { symbol: 'ETHUSDT', price: 2509.07, currency: 'USD', changePct: -1.04 },
  'BTC-USD': { symbol: 'BTC-USD', price: 82388.43, currency: 'USD', changePct: -1.61 },
  'BTCUSDT': { symbol: 'BTCUSDT', price: 82388.43, currency: 'USD', changePct: -1.61 },
  'SOL-USD': { symbol: 'SOL-USD', price: 107.74, currency: 'USD', changePct: -3.31 },
  'SOLUSDT': { symbol: 'SOLUSDT', price: 107.74, currency: 'USD', changePct: -3.31 },
  'XAUT-USD': { symbol: 'XAUT-USD', price: 4161.43, currency: 'USD', changePct: -0.70 },
  'LDO-USD': { symbol: 'LDO-USD', price: 0.417, currency: 'USD', changePct: -6.39 },
  'LDOUSDT': { symbol: 'LDOUSDT', price: 0.417, currency: 'USD', changePct: -6.39 },
  'BIO34812-USD': { symbol: 'BIO34812-USD', price: 0.0284, currency: 'USD', changePct: -5.88 },
  'BIO-USD': { symbol: 'BIO-USD', price: 0.0284, currency: 'USD', changePct: -5.88 },
  'BIOUSDT': { symbol: 'BIOUSDT', price: 0.0284, currency: 'USD', changePct: -5.88 },
  'SUI20947-USD': { symbol: 'SUI20947-USD', price: 1.07, currency: 'USD', changePct: -4.51 },
  'SUI-USD': { symbol: 'SUI-USD', price: 1.07, currency: 'USD', changePct: -4.51 },
  'SUIUSDT': { symbol: 'SUIUSDT', price: 1.07, currency: 'USD', changePct: -4.51 },
  'OP-USD': { symbol: 'OP-USD', price: 0.134, currency: 'USD', changePct: -6.41 },
  'OPUSDT': { symbol: 'OPUSDT', price: 0.134, currency: 'USD', changePct: -6.41 },
  'ARKM-USD': { symbol: 'ARKM-USD', price: 0.132, currency: 'USD', changePct: -4.09 },
  'ARKMUSDT': { symbol: 'ARKMUSDT', price: 0.132, currency: 'USD', changePct: -4.09 },
  'DOGE-USD': { symbol: 'DOGE-USD', price: 0.0848, currency: 'USD', changePct: -2.46 },
  'DOGEUSDT': { symbol: 'DOGEUSDT', price: 0.0848, currency: 'USD', changePct: -2.46 },
  'TOTAL': { symbol: 'TOTAL', price: 2840000000000, currency: 'USD', changePct: 1.45 },
  'TOTAL2': { symbol: 'TOTAL2', price: 1260000000000, currency: 'USD', changePct: 1.82 },
  'TOTAL3': { symbol: 'TOTAL3', price: 748500000000, currency: 'USD', changePct: 2.65 },
  'OTHERS': { symbol: 'OTHERS', price: 298200000000, currency: 'USD', changePct: 3.15 },
  'TOTALDEFI': { symbol: 'TOTALDEFI', price: 94100000000, currency: 'USD', changePct: 1.90 },
  'NVDA': { symbol: 'NVDA', price: 226.46, currency: 'USD', changePct: -1.23 },
  'AMZN': { symbol: 'AMZN', price: 259.88, currency: 'USD', changePct: -0.97 },
  'SOFI': { symbol: 'SOFI', price: 15.92, currency: 'USD', changePct: 0.95 },
  'AAPL': { symbol: 'AAPL', price: 339.66, currency: 'USD', changePct: 0.90 },
  'MSFT': { symbol: 'MSFT', price: 539.12, currency: 'USD', changePct: 0.76 },
  'TSLA': { symbol: 'TSLA', price: 379.24, currency: 'USD', changePct: -0.90 },
  'GOOGL': { symbol: 'GOOGL', price: 351.86, currency: 'USD', changePct: 0.06 },
  'META': { symbol: 'META', price: 748.66, currency: 'USD', changePct: 4.17 },
  'PLTR': { symbol: 'PLTR', price: 206.86, currency: 'USD', changePct: -1.05 },
  'AMD': { symbol: 'AMD', price: 590.47, currency: 'USD', changePct: -2.90 },
  'TSM': { symbol: 'TSM', price: 446.64, currency: 'USD', changePct: -1.47 },
  'AVGO': { symbol: 'AVGO', price: 354.83, currency: 'USD', changePct: -1.86 },
  'ABBV': { symbol: 'ABBV', price: 279.87, currency: 'USD', changePct: 1.23 },
  'THYAO.IS': { symbol: 'THYAO.IS', price: 285.75, currency: 'TRY', changePct: -0.61 },
  'THYAO': { symbol: 'THYAO', price: 285.75, currency: 'TRY', changePct: -0.61 },
  'TUPRS.IS': { symbol: 'TUPRS.IS', price: 384.75, currency: 'TRY', changePct: -0.39 },
  'TUPRS': { symbol: 'TUPRS', price: 384.75, currency: 'TRY', changePct: -0.39 },
  'FROTO.IS': { symbol: 'FROTO.IS', price: 73.85, currency: 'TRY', changePct: -1.07 },
  'FROTO': { symbol: 'FROTO', price: 73.85, currency: 'TRY', changePct: -1.07 },
  'EREGL.IS': { symbol: 'EREGL.IS', price: 37.60, currency: 'TRY', changePct: 0.75 },
  'EREGL': { symbol: 'EREGL', price: 37.60, currency: 'TRY', changePct: 0.75 },
  'ASELS.IS': { symbol: 'ASELS.IS', price: 341.75, currency: 'TRY', changePct: -2.71 },
  'ASELS': { symbol: 'ASELS', price: 341.75, currency: 'TRY', changePct: -2.71 },
  'BIMAS.IS': { symbol: 'BIMAS.IS', price: 396.50, currency: 'TRY', changePct: -1.55 },
  'BIMAS': { symbol: 'BIMAS', price: 396.50, currency: 'TRY', changePct: -1.55 },
  'KCHOL.IS': { symbol: 'KCHOL.IS', price: 206.90, currency: 'TRY', changePct: -0.53 },
  'KCHOL': { symbol: 'KCHOL', price: 206.90, currency: 'TRY', changePct: -0.53 },
  'SISE.IS': { symbol: 'SISE.IS', price: 37.60, currency: 'TRY', changePct: -1.16 },
  'SISE': { symbol: 'SISE', price: 37.60, currency: 'TRY', changePct: -1.16 },
  'GARAN.IS': { symbol: 'GARAN.IS', price: 129.80, currency: 'TRY', changePct: 0.39 },
  'GARAN': { symbol: 'GARAN', price: 129.80, currency: 'TRY', changePct: 0.39 },
  'AKBNK.IS': { symbol: 'AKBNK.IS', price: 68.35, currency: 'TRY', changePct: 0.74 },
  'AKBNK': { symbol: 'AKBNK', price: 68.35, currency: 'TRY', changePct: 0.74 },
  'QQQ': { symbol: 'QQQ', price: 495.0, currency: 'USD', changePct: 0.5 },
  'SPY': { symbol: 'SPY', price: 580.0, currency: 'USD', changePct: 0.3 },
  'VRT': { symbol: 'VRT', price: 239.88, currency: 'USD', changePct: -1.19 },
  'ALAB': { symbol: 'ALAB', price: 322.56, currency: 'USD', changePct: -5.74 },
  'CAMT': { symbol: 'CAMT', price: 148.02, currency: 'USD', changePct: -3.13 },
  'MRVL': { symbol: 'MRVL', price: 266.84, currency: 'USD', changePct: -3.07 },
  'POET': { symbol: 'POET', price: 6.43, currency: 'USD', changePct: -7.75 },
  // Major Indices Initial Quotes
  '^GSPC': { symbol: '^GSPC', price: 7799.44, currency: 'USD', changePct: -0.15 },
  'SPX': { symbol: 'SPX', price: 7799.44, currency: 'USD', changePct: -0.15 },
  '^IXIC': { symbol: '^IXIC', price: 27234.69, currency: 'USD', changePct: -0.48 },
  'NDX': { symbol: 'NDX', price: 27234.69, currency: 'USD', changePct: -0.48 },
  '^DJI': { symbol: '^DJI', price: 51812.26, currency: 'USD', changePct: 0.30 },
  'DJI': { symbol: 'DJI', price: 51812.26, currency: 'USD', changePct: 0.30 },
  '^RUT': { symbol: '^RUT', price: 2799.27, currency: 'USD', changePct: -0.27 },
  'RUT': { symbol: 'RUT', price: 2799.27, currency: 'USD', changePct: -0.27 },
  'XU100.IS': { symbol: 'XU100.IS', price: 12150.67, currency: 'TRY', changePct: -0.94 },
  'XU100': { symbol: 'XU100', price: 12150.67, currency: 'TRY', changePct: -0.94 },
  'XU030.IS': { symbol: 'XU030.IS', price: 15001.28, currency: 'TRY', changePct: -0.95 },
  'XU030': { symbol: 'XU030', price: 15001.28, currency: 'TRY', changePct: -0.95 }
};

export const AppProvider = ({ children }) => {
  // 1. Instant Rehydration State from localStorage SWR Cache to eliminate startup jump on Fn+F5
  const [holdings, setHoldings] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_cached_holdings');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return (benchmarkData?.holdings && benchmarkData.holdings.length > 0) ? benchmarkData.holdings : [];
  });

  const [goldPurchases, setGoldPurchases] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_cached_gold');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });

  const [allocation, setAllocation] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_cached_alloc');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed) return { cash_try: 0, cash_usd: 0, ...parsed };
      }
    } catch (e) {}
    return { ppf_balance_try: 45000, cash_try: 0, cash_usd: 0, targets: {}, guardrails: {} };
  });

  const [tradeLedger, setTradeLedger] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_cached_ledger');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });

  const [settings, setSettings] = useState({ currency: 'try', timeframe: '1y' });
  const [loading, setLoading] = useState(false);

  // Market quotes state with SWR (Stale-While-Revalidate) localStorage caching to eliminate startup jump
  const [marketQuotes, setMarketQuotes] = useState(() => {
    try {
      const cacheVer = localStorage.getItem('bloomberg_quotes_cache_version');
      if (cacheVer === '2026-10-12-live-v6') {
        const cached = localStorage.getItem('bloomberg_market_quotes');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Object.keys(parsed).length > 0) return parsed;
        }
      } else {
        localStorage.removeItem('bloomberg_market_quotes');
        localStorage.setItem('bloomberg_quotes_cache_version', '2026-10-12-live-v6');
      }
    } catch (e) {}
    return DEFAULT_INITIAL_QUOTES;
  });

  const [usdtry, setUsdtry] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_usdtry');
      if (cached && Number(cached) > 0) return Number(cached);
    } catch (e) {}
    return 49.03;
  });

  const [gramGoldPrice, setGramGoldPrice] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_gram_gold');
      if (cached && Number(cached) > 0) return Number(cached);
    } catch (e) {}
    return 6600.0;
  });

  const [lastMarketUpdate, setLastMarketUpdate] = useState(null);
  const [isUpdatingMarket, setIsUpdatingMarket] = useState(false);

  // Active UI tab & Currency
  // Default to 'market' (Global Piyasa Nabzı / Piyasa Özeti) as in original terminal
  const [activeTab, setActiveTab] = useState('market'); 
  const [lastNavigatedFrom, setLastNavigatedFrom] = useState(null);

  // Top 10 Quant Persistent Filters
  const [top10MarketFilter, setTop10MarketFilterState] = useState(() => {
    try {
      return localStorage.getItem('bloomberg_top10_market') || 'all';
    } catch (e) {
      return 'all';
    }
  });
  const setTop10MarketFilter = useCallback((val) => {
    setTop10MarketFilterState(val);
    try {
      localStorage.setItem('bloomberg_top10_market', val);
    } catch (e) {}
  }, []);

  const [top10StyleFilter, setTop10StyleFilter] = useState('all');
  const [top10Search, setTop10Search] = useState('');

  // Model Portfolio Persistent Market Filter
  const [modelPortfolioSelectedMarket, setModelPortfolioSelectedMarketState] = useState(() => {
    try {
      return localStorage.getItem('bloomberg_model_market') || 'master';
    } catch (e) {
      return 'master';
    }
  });
  const setModelPortfolioSelectedMarket = useCallback((val) => {
    setModelPortfolioSelectedMarketState(val);
    try {
      localStorage.setItem('bloomberg_model_market', val);
    } catch (e) {}
  }, []);

  const [currentCurrency, setCurrentCurrency] = useState('try'); // 'try' or 'usd'

  // Theme state: 'dark' (default Obsidian) or 'light' (Koyfin / TradingView)
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem('bloomberg_theme') || 'dark';
    } catch (e) {
      return 'dark';
    }
  });

  const setTheme = useCallback((val) => {
    setThemeState(val);
    try {
      localStorage.setItem('bloomberg_theme', val);
    } catch (e) {}
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', val);
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  const [toast, setToast] = useState(null);

  // Smart Price, Support & Trailing Stop Alerts (Firestore + localStorage)
  const [priceAlerts, setPriceAlerts] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_price_alerts_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  });

  const [alertSoundEnabled, setAlertSoundEnabledState] = useState(() => {
    try {
      const saved = localStorage.getItem('bloomberg_alert_sound');
      return saved !== 'false';
    } catch (e) {
      return true;
    }
  });

  const setAlertSoundEnabled = useCallback((val) => {
    setAlertSoundEnabledState(Boolean(val));
    try {
      localStorage.setItem('bloomberg_alert_sound', String(Boolean(val)));
    } catch (e) {}
  }, []);

  // Per-Position Investment Thesis & Exit Plan Journal (Firestore + localStorage)
  const [positionTheses, setPositionTheses] = useState(() => {
    try {
      const cached = localStorage.getItem('bloomberg_position_theses_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  });

  const notifiedAlertIdsRef = useRef(new Set());

  const playAlertChime = useCallback(() => {
    if (!alertSoundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const playTone = (freq, startOffset, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };
      playTone(880, 0, 0.18);
      playTone(1174.66, 0.16, 0.25);
    } catch (e) {}
  }, [alertSoundEnabled]);

  const showToast = useCallback((message, icon = 'ℹ️', duration = 3500) => {
    setToast({ message, icon, id: Date.now() });
    setTimeout(() => setToast(null), duration);
  }, []);

  const syncSharedPortfolioBridge = (list) => {
    if (!Array.isArray(list)) return;
    fetch('/api/sync-portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        holdings: list,
        lastUpdated: new Date().toISOString()
      })
    }).catch(() => {});
  };

  // 1. Subscribe to Firestore Collections & Real-Time Sync
  useEffect(() => {
    const unsubHoldings = onSnapshot(collection(db, 'holdings'), (snap) => {
      const seenIds = new Set();
      const list = [];
      snap.docs.forEach(d => {
        if (seenIds.has(d.id)) return;
        seenIds.add(d.id);
        const item = d.data();
        const sym = (item.ticker || '').toUpperCase();
        const clean = sym.replace('.IS', '').replace('-USD', '');
        let type = item.type;
        // Auto-fix misclassified cryptos (such as LDO, BIO, SUI, etc.)
        if (KNOWN_CRYPTO_SET.has(clean) || KNOWN_CRYPTO_SET.has(sym)) {
          if (type !== 'Kripto') {
            type = 'Kripto';
            try {
              updateDoc(doc(db, 'holdings', d.id), { type: 'Kripto' });
            } catch (err) {}
          }
        }
        list.push({ ...item, type, id: d.id });
      });
      setHoldings(list);
      setLoading(false);
      try {
        localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(list));
        syncSharedPortfolioBridge(list);
      } catch (e) {}
    });

    const unsubGold = onSnapshot(collection(db, 'gold_purchases'), (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
      setGoldPurchases(list);
      try {
        localStorage.setItem('bloomberg_cached_gold', JSON.stringify(list));
      } catch (e) {}
    });

    const unsubAlloc = onSnapshot(doc(db, 'allocation', 'current'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setAllocation(data);
        try {
          localStorage.setItem('bloomberg_cached_alloc', JSON.stringify(data));
        } catch (e) {}
      }
    });

    const unsubLedger = onSnapshot(collection(db, 'trade_ledger'), (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
      setTradeLedger(list);
      try {
        localStorage.setItem('bloomberg_cached_ledger', JSON.stringify(list));
      } catch (e) {}
    });

    const unsubSettings = onSnapshot(doc(db, 'settings', 'preferences'), (docSnap) => {
      if (docSnap.exists()) {
        const s = docSnap.data();
        setSettings(s);
        if (s.currency) setCurrentCurrency(s.currency);
      }
    });

    const unsubAlerts = onSnapshot(collection(db, 'price_alerts'), (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
      setPriceAlerts(list);
      try {
        localStorage.setItem('bloomberg_price_alerts_v1', JSON.stringify(list));
      } catch (e) {}
    }, () => {});

    const unsubTheses = onSnapshot(collection(db, 'position_theses'), (snap) => {
      const map = {};
      snap.docs.forEach(d => {
        map[d.id.toUpperCase()] = { ...d.data(), id: d.id };
      });
      setPositionTheses(map);
      try {
        localStorage.setItem('bloomberg_position_theses_v1', JSON.stringify(map));
      } catch (e) {}
    }, () => {});

    return () => {
      unsubHoldings();
      unsubGold();
      unsubAlloc();
      unsubLedger();
      unsubSettings();
      unsubAlerts();
      unsubTheses();
    };
  }, []);

  // 2. Live Market Data Fetcher
  const fetchMarketData = useCallback(async () => {
    setIsUpdatingMarket(true);
    try {
      const symbolsToFetch = new Set([
        'USDTRY=X', 'GC=F', '^GSPC', 'XU100.IS', 'XU030.IS', '^IXIC', '^DJI', '^RUT', 'BTC-USD', 'ETH-USD',
        'SPY', 'QQQ', 'DIA', 'IWM', 'MDY', 'IJR', '^TNX', '^VIX', 'BZ=F',
        // Far East / Asia Semiconductor & Liquidity Indices
        '^N225', '^KS11', '^HSI', '^TWII',
        'DX-Y.NYB', 'SI=F', 'CL=F', '2YY=F',
        // Macro Capital Flow & Liquidity Radar Assets
        'TLT', 'HYG', 'LQD', 'HG=F', 'BIL', 'EEM',
        // US Tech & Wall Street Core Leaders (Top 10 & Leaders)
        'NVDA', 'AMZN', 'SOFI', 'AAPL', 'MSFT', 'TSLA', 'GOOGL', 'META', 'PLTR', 'AMD', 'TSM', 'AVGO',
        'CVX', 'XOM', 'ABBV', 'TXN', 'MRK', 'JPM', 'LLY', 'JNJ', 'QCOM', 'CSCO', 'CAT', 'GLD', 'ITA', 'SCHD',
        // Quant Screener & Trade Momentum Leaders
        'APP', 'BE', 'MU', 'ASML', 'LRCX', 'KLAC', 'AMAT', 'FIX', 'ANET', 'CRDO', 'COHR', 'AXON', 'SYM', 'ASND', 'EXEL', 'ISRG', 'UNH', 'WSM', 'COST', 'MELI', 'V', 'MA', 'BRK-B', 'NFLX', 'ORCL', 'CRM',
        // BIST Core Leaders (Top 10 & Leaders)
        'THYAO.IS', 'TUPRS.IS', 'FROTO.IS', 'EREGL.IS', 'ASELS.IS', 'BIMAS.IS', 'KCHOL.IS', 'SISE.IS', 'GARAN.IS', 'AKBNK.IS', 'BYDNR.IS', 'BYDNR',
        'AGHOL.IS', 'KRDMD.IS', 'SOKM.IS', 'CCOLA.IS', 'BRSAN.IS', 'VAKBN.IS', 'TRGYO.IS', 'AEFES.IS', 'HALKB.IS', 'TOASO.IS',
        'MGROS.IS', 'ASTOR.IS', 'ENKAI.IS', 'PGSUS.IS', 'DOAS.IS', 'MAVI.IS', 'TCELL.IS', 'TTKOM.IS', 'ISCTR.IS', 'YKBNK.IS', 'SAHOL.IS', 'KOZAL.IS',
        // Potential & Radar Stocks (Multi-Baggers)
        'SPCX', 'DRAM', 'VRT', 'ALAB', 'CAMT', 'MRVL', 'POET', 'VKTX', 'RXRX', 'IONQ'
      ]);
      
      const currentHoldings = holdings.length > 0 ? holdings : (() => {
        try {
          return JSON.parse(localStorage.getItem('bloomberg_cached_holdings') || '[]');
        } catch (e) {
          return [];
        }
      })();

      currentHoldings.forEach(h => {
        const rawUpper = (h.ticker || '').toUpperCase();
        let sym = h.clean_ticker || TICKER_MAP[rawUpper];
        const isBistLike = (h.currency === 'TRY' || !h.cost_rate || Number(h.cost_rate) <= 1.5) &&
          (h.type === 'Hisse' || h.type === 'hisse' || h.type === 'Hisse Senedi' || !rawUpper.includes('-'));

        if (!sym) {
          if (isBistLike && !rawUpper.endsWith('.IS') && !KNOWN_CRYPTO_SET.has(rawUpper)) {
            sym = `${rawUpper}.IS`;
          } else if (rawUpper.endsWith('USD') && !rawUpper.includes('-')) {
            const base = rawUpper.slice(0, -3);
            sym = TICKER_MAP[`${base}-USD`] || TICKER_MAP[base] || `${base}-USD`;
          } else {
            sym = h.ticker;
          }
        }
        if (sym) {
          symbolsToFetch.add(sym);
          if (sym.endsWith('.IS')) symbolsToFetch.add(sym.replace('.IS', ''));
          else if (isBistLike) symbolsToFetch.add(`${sym}.IS`);
        }
      });

      // Also include any active alert tickers so watchlist alerts stay live
      (priceAlerts || []).forEach(a => {
        const raw = (a.ticker || '').toUpperCase().trim();
        if (!raw || raw === 'GRAM_ALTIN') return;
        const mapped = TICKER_MAP[raw] || raw;
        symbolsToFetch.add(mapped);
        if (a.currency === 'TRY' && !mapped.endsWith('.IS') && !mapped.includes('-')) {
          symbolsToFetch.add(`${mapped}.IS`);
        }
      });

      const symList = Array.from(symbolsToFetch).join(',');
      
      const safetyTimer = setTimeout(() => {
        setIsUpdatingMarket(false);
      }, 5000);

      // Try local/vercel API route first with 4s timeout
      let fetchedQuotes = {};
      try {
        const c1 = new AbortController();
        const t1 = setTimeout(() => c1.abort(), 4000);
        const res = await fetch(`/api/market?symbols=${encodeURIComponent(symList)}`, { signal: c1.signal });
        clearTimeout(t1);
        if (res.ok) {
          const json = await res.json();
          if (json.status === 'success') {
            fetchedQuotes = json.data;
          }
        }
      } catch (e) {
        // Fallback
      }

      // If API empty or failed, fetch individually with 2.5s timeout
      if (Object.keys(fetchedQuotes).length === 0) {
        const promises = Array.from(symbolsToFetch).map(async (s) => {
          try {
            const rawUpper = s.toUpperCase();
            let cleanS = TICKER_MAP[rawUpper];
            if (!cleanS) {
              if (rawUpper.endsWith('USD') && !rawUpper.includes('-')) {
                const base = rawUpper.slice(0, -3);
                cleanS = TICKER_MAP[`${base}-USD`] || TICKER_MAP[base] || `${base}-USD`;
              } else {
                cleanS = s;
              }
            }
            const c2 = new AbortController();
            const t2 = setTimeout(() => c2.abort(), 2500);
            const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanS)}?interval=1d&range=5d`, { signal: c2.signal });
            clearTimeout(t2);
            if (!r.ok) return;
            const j = await r.json();
            const meta = j?.chart?.result?.[0]?.meta;
            if (meta) {
              const p = meta.regularMarketPrice || meta.chartPreviousClose || 0;
              const closes = (j?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || [])
                .filter(c => typeof c === 'number' && !isNaN(c));

              let changePct = (meta.regularMarketChangePercent !== undefined && meta.regularMarketChangePercent !== null)
                ? Number(meta.regularMarketChangePercent)
                : null;

              let prev = meta.previousClose;
              if (changePct !== null && !isNaN(changePct)) {
                if (!prev && p > 0) {
                  prev = p / (1 + changePct / 100);
                }
              } else if (prev) {
                changePct = prev > 0 ? ((p - prev) / prev) * 100 : 0;
              } else if (closes.length >= 2) {
                prev = closes[closes.length - 2];
                changePct = prev > 0 ? ((p - prev) / prev) * 100 : 0;
              } else {
                prev = p;
                changePct = 0;
              }

              let change = p - prev;

              // Enforce sign harmony
              if (changePct > 0 && change < 0) {
                change = Math.abs(change);
                prev = p - change;
              } else if (changePct < 0 && change > 0) {
                change = -Math.abs(change);
                prev = p - change;
              }

              const quoteObj = {
                symbol: s,
                resolvedSymbol: cleanS,
                price: p,
                previousClose: prev,
                change: change,
                changePct: changePct,
                currency: meta.currency || (cleanS.endsWith('.IS') ? 'TRY' : 'USD')
              };
              fetchedQuotes[s] = quoteObj;
              fetchedQuotes[cleanS] = quoteObj;
              if (s.endsWith('-USD')) {
                fetchedQuotes[s.replace('-USD', 'USD')] = quoteObj;
                fetchedQuotes[s.replace('-USD', '')] = quoteObj;
              }
              if (s === 'DX-Y.NYB') fetchedQuotes['DXY'] = quoteObj;
              if (s === 'GC=F') fetchedQuotes['GOLD'] = quoteObj;
              if (s === 'SI=F') fetchedQuotes['SILVER'] = quoteObj;
              if (s === 'BZ=F') fetchedQuotes['BRENT'] = quoteObj;
              if (s === 'CL=F') fetchedQuotes['WTI'] = quoteObj;
              if (s === '^TNX') fetchedQuotes['US10Y'] = quoteObj;
              if (s === '2YY=F') fetchedQuotes['US2Y'] = quoteObj;
              if (s === '^VIX') fetchedQuotes['VIX'] = quoteObj;
              if (s === '^GSPC') { fetchedQuotes['SP500'] = quoteObj; fetchedQuotes['SPX'] = quoteObj; }
              if (s === '^IXIC' || s === '^NDX') { fetchedQuotes['NDX'] = quoteObj; fetchedQuotes['NASDAQ'] = quoteObj; }
              if (s === '^DJI') { fetchedQuotes['DJI'] = quoteObj; fetchedQuotes['DOW'] = quoteObj; }
              if (s === '^RUT') { fetchedQuotes['RUT'] = quoteObj; fetchedQuotes['R2000'] = quoteObj; fetchedQuotes['RUSSELL'] = quoteObj; }
              if (s === 'XU100.IS') { fetchedQuotes['BIST100'] = quoteObj; fetchedQuotes['XU100'] = quoteObj; }
              if (s === 'XU030.IS') { fetchedQuotes['BIST30'] = quoteObj; fetchedQuotes['XU030'] = quoteObj; }
              if (s === 'BTC-USD') fetchedQuotes['BTC'] = quoteObj;
              if (s === 'ETH-USD') fetchedQuotes['ETH'] = quoteObj;
            }
          } catch (err) {}
        });
        await Promise.all(promises);
      }

      // Extract USDTRY rate
      const usdRate = fetchedQuotes['USDTRY=X']?.price || (marketQuotes['USDTRY=X']?.price) || 49.03;
      setUsdtry(usdRate);

      // Extract Gold Ounce price and calculate Gram Gold TRY
      const goldOunceUSD = fetchedQuotes['GC=F']?.price || (marketQuotes['GC=F']?.price) || 4200.0;
      const calcGramGold = (goldOunceUSD / 31.1034768) * usdRate;
      const finalGramGold = calcGramGold > 0 ? calcGramGold : (gramGoldPrice || 6600.0);
      setGramGoldPrice(finalGramGold);

      if (Object.keys(fetchedQuotes).length > 0) {
        setMarketQuotes(prev => {
          const merged = { ...prev, ...fetchedQuotes };
          try {
            localStorage.setItem('bloomberg_market_quotes', JSON.stringify(merged));
            localStorage.setItem('bloomberg_quotes_cache_version', '2026-10-12-live-v6');
            localStorage.setItem('bloomberg_usdtry', String(usdRate));
            localStorage.setItem('bloomberg_gram_gold', String(finalGramGold));
          } catch (err) {}
          return merged;
        });
      }
      setLastMarketUpdate(new Date());
    } catch (err) {
      console.warn('Market data fetch error:', err);
    } finally {
      setIsUpdatingMarket(false);
    }
  }, [holdings]);

  // Initial and periodic market refresh
  useEffect(() => {
    fetchMarketData();
    const interval = setInterval(fetchMarketData, 45000); // 45s refresh
    return () => clearInterval(interval);
  }, [fetchMarketData]);

  // On-demand single stock live quote fetcher (supports any US or BIST ticker)
  const fetchSingleQuote = useCallback(async (rawTicker) => {
    if (!rawTicker) return null;
    const clean = rawTicker.toUpperCase().trim();
    let sym = clean;
    const isBist = clean.endsWith('.IS') || ['THYAO', 'TUPRS', 'EREGL', 'FROTO', 'BYDNR', 'BIMAS', 'ASELS', 'KCHOL', 'SISE', 'SAHOL', 'AKBNK', 'GARAN', 'ISCTR', 'YKBNK'].includes(clean);
    if (isBist && !clean.endsWith('.IS')) {
      sym = `${clean}.IS`;
    }

    try {
      const c1 = new AbortController();
      const t1 = setTimeout(() => c1.abort(), 3500);
      const res = await fetch(`/api/market?symbols=${encodeURIComponent(sym)}`, { signal: c1.signal });
      clearTimeout(t1);
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success' && json.data) {
          const q = json.data[sym] || json.data[clean];
          if (q && q.price > 0) {
            setMarketQuotes(prev => ({ ...prev, [clean]: q, [sym]: q }));
            return q;
          }
        }
      }
    } catch (e) {}

    try {
      const c2 = new AbortController();
      const t2 = setTimeout(() => c2.abort(), 3000);
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=5d`, { signal: c2.signal });
      clearTimeout(t2);
      if (r.ok) {
        const j = await r.json();
        const meta = j?.chart?.result?.[0]?.meta;
        if (meta) {
          const p = meta.regularMarketPrice || meta.chartPreviousClose || 0;
          const prev = meta.previousClose || p;
          const changePct = meta.regularMarketChangePercent != null 
            ? Number(meta.regularMarketChangePercent) 
            : (prev > 0 ? ((p - prev) / prev) * 100 : 0);
          const qObj = {
            symbol: clean,
            resolvedSymbol: sym,
            price: p,
            previousClose: prev,
            change: p - prev,
            changePct: changePct,
            currency: meta.currency || (sym.endsWith('.IS') ? 'TRY' : 'USD')
          };
          setMarketQuotes(prev => ({ ...prev, [clean]: qObj, [sym]: qObj }));
          return qObj;
        }
      }
    } catch (e) {}

    return marketQuotes[clean] || marketQuotes[sym] || null;
  }, [marketQuotes]);

  // 3. Robust Portfolio Mathematical Aggregations
  const portfolioSummary = useMemo(() => {
    let totalCostTRY = 0;
    let totalValTRY = 0;
    let dayPLTRYTotal = 0;

    // A) Holdings Calculation with currency normalization
    // Strict Deduplication to guarantee no double rows or mathematical double-counting
    const uniqueHoldingsMap = new Map();
    holdings.forEach(h => {
      const rawUpper = (h.ticker || '').toUpperCase();
      const cleanUpper = (h.clean_ticker || '').toUpperCase();
      const key = (h.id || cleanUpper || rawUpper).replace(/[/\.]/g, '_');
      if (!uniqueHoldingsMap.has(key)) {
        uniqueHoldingsMap.set(key, h);
      }
    });
    const uniqueHoldings = Array.from(uniqueHoldingsMap.values());
    const enrichedHoldings = uniqueHoldings.map(h => {
      const rawUpper = (h.ticker || '').toUpperCase();
      const cleanUpper = (h.clean_ticker || '').toUpperCase();
      let sym = cleanUpper || TICKER_MAP[rawUpper];
      const isTurkishEquity = (h.currency === 'TRY' || !h.cost_rate || Number(h.cost_rate) <= 1.5) &&
        (h.type === 'Hisse' || h.type === 'hisse' || h.type === 'Hisse Senedi' || !rawUpper.includes('-'));

      if (!sym) {
        if (isTurkishEquity && !rawUpper.endsWith('.IS') && !KNOWN_CRYPTO_SET.has(rawUpper)) {
          sym = `${rawUpper}.IS`;
        } else if (rawUpper.endsWith('USD') && !rawUpper.includes('-')) {
          const base = rawUpper.slice(0, -3);
          sym = TICKER_MAP[`${base}-USD`] || TICKER_MAP[base] || `${base}-USD`;
        } else {
          sym = h.ticker;
        }
      }

      // Universal multi-alias quote lookup
      const quote = marketQuotes[sym] 
        || (sym.endsWith('.IS') ? marketQuotes[sym.replace('.IS', '')] : marketQuotes[`${sym}.IS`])
        || marketQuotes[rawUpper] 
        || (rawUpper.endsWith('.IS') ? marketQuotes[rawUpper.replace('.IS', '')] : marketQuotes[`${rawUpper}.IS`])
        || marketQuotes[rawUpper.replace('-USD', 'USD')]
        || marketQuotes[rawUpper.replace('-USD', '')]
        || marketQuotes[h.ticker] 
        || {};

      // User holding tracking currency
      // If cost_rate > 1.5 or currency === 'USD', it was bought in USD (e.g. SPCX, DRAM, NVDA, TSM, ABBV)
      const isHoldingUSD = h.currency === 'USD' || (Number(h.cost_rate) > 1.5);
      const effectiveRate = Number(h.cost_rate) > 1.5 ? Number(h.cost_rate) : usdtry;

      const hasQuote = quote.price !== undefined && quote.price !== null && Number(quote.price) > 0;
      // If live quote is not found, use last recorded/persisted price from database before falling back to avg_cost
      const lastRecordedPrice = Number(h.current_price) || Number(h.currentPrice) || Number(h.last_price) || 0;
      
      // Support manual / user-locked price override
      const isManualPrice = h.manual_price !== undefined && h.manual_price !== null && Number(h.manual_price) > 0;
      const livePrice = isManualPrice
        ? Number(h.manual_price)
        : (hasQuote ? Number(quote.price) : (lastRecordedPrice > 0 ? lastRecordedPrice : (h.avg_cost || 0)));

      let prevClose = quote.previousClose !== undefined 
        ? Number(quote.previousClose) 
        : (hasQuote && quote.changePct !== undefined && Number(quote.price) > 0
            ? (Number(quote.price) / (1 + (quote.changePct || 0) / 100))
            : (lastRecordedPrice > 0 ? lastRecordedPrice : livePrice));

      let changePct;
      if (isManualPrice) {
        if (h.manual_change_pct !== undefined && h.manual_change_pct !== null && h.manual_change_pct !== '') {
          changePct = Number(h.manual_change_pct);
        } else if (prevClose > 0 && Math.abs(livePrice - prevClose) > 0.0001) {
          changePct = Number((((livePrice - prevClose) / prevClose) * 100).toFixed(2));
        } else {
          changePct = 0;
        }
      } else {
        changePct = quote.changePct !== undefined 
          ? Number(quote.changePct) 
          : (h.day_change_pct !== undefined ? Number(h.day_change_pct) : (h.changePct !== undefined ? Number(h.changePct) : 0));
      }

      // Clean check if sym is BIST
      const isBIST = sym.endsWith('.IS') || (h.type === 'Hisse' && h.currency === 'TRY' && !isHoldingUSD && !sym.includes('-USD'));

      // If quote is not yet loaded from network, price is avg_cost whose currency is isHoldingUSD
      const quoteCurrency = hasQuote
        ? (quote.currency || (sym.endsWith('.IS') ? 'TRY' : 'USD'))
        : (isHoldingUSD ? 'USD' : (isBIST ? 'TRY' : (h.currency || 'TRY')));

      let costTRY = 0;
      let costUSD = 0;
      let valTRY = 0;
      let valUSD = 0;
      let livePriceTRY = 0;
      let livePriceUSD = 0;

      // Normalize live price into both currencies
      if (quoteCurrency === 'USD') {
        livePriceUSD = livePrice;
        livePriceTRY = livePrice * usdtry;
      } else {
        livePriceTRY = livePrice;
        livePriceUSD = usdtry > 0 ? (livePrice / usdtry) : 0;
      }

      if (isHoldingUSD) {
        costUSD = (h.shares || 0) * (h.avg_cost || 0);
        costTRY = costUSD * effectiveRate;
        valUSD = (h.shares || 0) * livePriceUSD;
        valTRY = valUSD * usdtry;
      } else {
        // Holding is bought/tracked in TRY (e.g. BYDNR, or Cryptos bought in TRY)
        costTRY = (h.shares || 0) * (h.avg_cost || 0);
        costUSD = effectiveRate > 0 ? (costTRY / effectiveRate) : 0;
        valTRY = (h.shares || 0) * livePriceTRY;
        valUSD = usdtry > 0 ? (valTRY / usdtry) : 0;
      }

      const profitTRY = valTRY - costTRY;
      const profitUSD = valUSD - costUSD;
      const returnPct = costTRY > 0 ? (profitTRY / costTRY) * 100 : 0;

      // True 24-hour day change calculation (Guaranteed sign harmony with changePct)
      let dayPLTRY = 0;
      let dayPLUSD = 0;
      if (livePrice > 0 && (h.shares || 0) > 0) {
        let changePerShare = 0;
        if (changePct !== 0) {
          changePerShare = livePrice * (changePct / 100) / (1 + changePct / 100);
        } else if (prevClose > 0 && Math.abs(livePrice - prevClose) > 0.000001) {
          changePerShare = livePrice - prevClose;
        }

        // Safety Invariant: The sign of changePerShare and changePct must never diverge!
        if (changePct > 0 && changePerShare < 0) {
          changePerShare = Math.abs(changePerShare);
        } else if (changePct < 0 && changePerShare > 0) {
          changePerShare = -Math.abs(changePerShare);
        }

        if (quoteCurrency === 'USD') {
          dayPLUSD = (h.shares || 0) * changePerShare;
          dayPLTRY = dayPLUSD * usdtry;
        } else {
          dayPLTRY = (h.shares || 0) * changePerShare;
          dayPLUSD = usdtry > 0 ? (dayPLTRY / usdtry) : 0;
        }
      }

      totalCostTRY += costTRY;
      totalValTRY += valTRY;
      dayPLTRYTotal += dayPLTRY;

      return {
        ...h,
        cleanTicker: sym,
        isManualPrice,
        manual_price: h.manual_price,
        manual_change_pct: h.manual_change_pct,
        livePrice,
        livePriceTRY,
        livePriceUSD,
        prevClose,
        changePct,
        quoteCurrency,
        costTRY,
        valTRY,
        costUSD,
        valUSD,
        profitTRY,
        profitUSD,
        returnPct,
        dayPLTRY,
        dayPLUSD,
        isHoldingUSD
      };
    });

    // B) Gram Gold Calculation (Kur Kalkanı)
    const totalGrams = goldPurchases.reduce((acc, g) => acc + (Number(g.grams) || 0), 0);
    const totalGoldCostTRY = goldPurchases.reduce((acc, g) => acc + ((Number(g.grams) || 0) * (Number(g.buy_price_try) || 0)), 0);
    const totalGoldValTRY = totalGrams * gramGoldPrice;
    const goldProfitTRY = totalGoldValTRY - totalGoldCostTRY;
    const goldReturnPct = totalGoldCostTRY > 0 ? (goldProfitTRY / totalGoldCostTRY) * 100 : 0;

    totalCostTRY += totalGoldCostTRY;
    totalValTRY += totalGoldValTRY;

    // C) PPF & Serbest Nakit Tamponu (Kuru Barut & Alım Gücü)
    const ppfBalanceTRY = Number(allocation.ppf_balance_try) || 0;
    const cashTRY = Number(allocation.cash_try) || 0;
    const cashUSD = Number(allocation.cash_usd) || 0;
    const cashUSDinTRY = cashUSD * usdtry;
    const totalFreeCashTRY = cashTRY + cashUSDinTRY;
    const totalFreeCashUSD = usdtry > 0 ? (totalFreeCashTRY / usdtry) : 0;

    // Both PPF and Serbest Nakit are liquid cash assets (cost basis = current value)
    totalCostTRY += ppfBalanceTRY + totalFreeCashTRY;
    totalValTRY += ppfBalanceTRY + totalFreeCashTRY;

    // D) Realized P&L from Trade Ledger
    const totalRealizedPL_TRY = tradeLedger.reduce((acc, t) => acc + (Number(t.realized_pl_try) || 0), 0);
    const totalRealizedPL_USD = tradeLedger.reduce((acc, t) => acc + (Number(t.realized_pl_usd) || 0), 0);
    const totalProceedsTRY = tradeLedger.reduce((acc, t) => acc + (Number(t.total_proceeds_try || t.proceeds_try) || 0), 0);
    const totalProceedsUSD = tradeLedger.reduce((acc, t) => acc + (Number(t.total_proceeds_usd || t.proceeds_usd) || 0), 0);

    const winningTrades = tradeLedger.filter(t => (Number(t.realized_pl_try) || 0) > 0.01).length;
    const losingTrades = tradeLedger.filter(t => (Number(t.realized_pl_try) || 0) < -0.01).length;
    const winRatePct = tradeLedger.length > 0 ? (winningTrades / tradeLedger.length) * 100 : 100;

    // E) Consolidated Figures
    const unrealizedProfitTRY = totalValTRY - totalCostTRY;
    const unrealizedProfitUSD = unrealizedProfitTRY / usdtry;
    const unrealizedReturnPct = totalCostTRY > 0 ? (unrealizedProfitTRY / totalCostTRY) * 100 : 0;

    const consolidatedProfitTRY = unrealizedProfitTRY + totalRealizedPL_TRY;
    const consolidatedProfitUSD = unrealizedProfitUSD + totalRealizedPL_USD;
    const consolidatedReturnPct = totalCostTRY > 0 ? (consolidatedProfitTRY / totalCostTRY) * 100 : 0;

    const dayPLUSD = dayPLTRYTotal / usdtry;
    const dayPLPct = (totalValTRY - dayPLTRYTotal) > 0 ? (dayPLTRYTotal / (totalValTRY - dayPLTRYTotal)) * 100 : 0;

    return {
      totalValTRY,
      totalValUSD: totalValTRY / usdtry,
      totalCostTRY,
      totalCostUSD: totalCostTRY / usdtry,
      unrealizedProfitTRY,
      unrealizedProfitUSD,
      unrealizedReturnPct,
      realizedProfitTRY: totalRealizedPL_TRY,
      realizedProfitUSD: totalRealizedPL_USD,
      totalProceedsTRY,
      totalProceedsUSD,
      consolidatedProfitTRY,
      consolidatedProfitUSD,
      consolidatedReturnPct,
      dayPLTRY: dayPLTRYTotal,
      dayPLUSD,
      dayPLPct,
      tradesCount: tradeLedger.length,
      winningTrades,
      losingTrades,
      winRatePct,
      enrichedHoldings,
      totalGrams,
      totalGoldValTRY,
      totalGoldCostTRY,
      goldProfitTRY,
      goldReturnPct,
      gramGoldPrice,
      ppfBalanceTRY,
      cashTRY,
      cashUSD,
      cashUSDinTRY,
      totalFreeCashTRY,
      totalFreeCashUSD,
      buyingPowerTRY: totalFreeCashTRY,
      buyingPowerUSD: totalFreeCashUSD,
      totalCashAndPPF_TRY: ppfBalanceTRY + totalFreeCashTRY,
      totalCashAndPPF_USD: usdtry > 0 ? (ppfBalanceTRY + totalFreeCashTRY) / usdtry : 0,
      totalShieldValTRY: totalGoldValTRY + ppfBalanceTRY, // Stratejik Zırh (Altın + PPF)
      totalLiquidTRY: totalGoldValTRY + ppfBalanceTRY + totalFreeCashTRY, // Toplam Likit Servet
      usdtry
    };
  }, [holdings, goldPurchases, allocation, tradeLedger, marketQuotes, usdtry, gramGoldPrice]);

  // Automatic Real-Time Broadcast to H2B Terminal via Local Shared Bridge
  useEffect(() => {
    if (!portfolioSummary || !Array.isArray(portfolioSummary.enrichedHoldings) || portfolioSummary.enrichedHoldings.length === 0) return;

    const timeout = setTimeout(() => {
      const exportList = portfolioSummary.enrichedHoldings.map(h => ({
        id: h.id || h.cleanTicker || h.ticker,
        ticker: h.ticker,
        clean_ticker: h.cleanTicker || h.ticker,
        name: h.name || h.ticker,
        type: h.type,
        shares: Number(h.shares || 0),
        avg_cost: Number(h.avg_cost || 0),
        currency: h.currency || (h.isHoldingUSD ? 'USD' : 'TRY'),
        quote_currency: h.quoteCurrency || (h.isHoldingUSD ? 'USD' : 'TRY'),
        unit_cost_try: Number(((h.costTRY || 0) / (h.shares || 1)).toFixed(2)),
        unit_cost_usd: Number(((h.costUSD || 0) / (h.shares || 1)).toFixed(2)),
        unit_val_try: Number(((h.valTRY || 0) / (h.shares || 1)).toFixed(2)),
        unit_val_usd: Number(((h.valUSD || 0) / (h.shares || 1)).toFixed(2)),
        cost_rate: Number(h.cost_rate || 1),
        current_price: Number(h.livePrice || h.current_price || h.avg_cost || 0),
        prev_price: Number(h.prevClose || h.livePrice || 0),
        day_change_pct: Number(h.changePct || 0),
        day_pl_try: Number(h.dayPLTRY || 0),
        day_pl_usd: Number(h.dayPLUSD || 0),
        val_try: Number(h.valTRY || 0),
        val_usd: Number(h.valUSD || 0),
        cost_try: Number(h.costTRY || 0),
        cost_usd: Number(h.costUSD || 0),
        profit_try: Number(h.profitTRY || 0),
        profit_usd: Number(h.profitUSD || 0),
        return_pct: Number(h.returnPct || 0)
      }));

      // Add Gram Gold position only if not already in list
      if (portfolioSummary.totalGrams > 0 && !exportList.some(item => item.id === 'bloomberg_gram_altin' || item.ticker === 'GRAM_ALTIN')) {
        exportList.push({
          id: 'bloomberg_gram_altin',
          ticker: 'GRAM_ALTIN',
          clean_ticker: 'GRAM_ALTIN',
          name: 'Gram Altın (Kur Kalkanı)',
          type: 'Altın',
          shares: Number(portfolioSummary.totalGrams || 0),
          avg_cost: Number(((portfolioSummary.totalGoldCostTRY || 0) / (portfolioSummary.totalGrams || 1)).toFixed(2)),
          currency: 'TRY',
          cost_rate: 1,
          current_price: Number(portfolioSummary.gramGoldPrice || gramGoldPrice || 0),
          prev_price: Number(((portfolioSummary.gramGoldPrice || gramGoldPrice || 0) * 0.99).toFixed(2)),
          val_try: Number(portfolioSummary.totalGoldValTRY || 0),
          val_usd: usdtry > 0 ? Number((portfolioSummary.totalGoldValTRY / usdtry).toFixed(2)) : 0,
          cost_try: Number(portfolioSummary.totalGoldCostTRY || 0),
          cost_usd: usdtry > 0 ? Number((portfolioSummary.totalGoldCostTRY / usdtry).toFixed(2)) : 0,
          profit_try: Number(portfolioSummary.goldProfitTRY || 0),
          profit_usd: usdtry > 0 ? Number((portfolioSummary.goldProfitTRY / usdtry).toFixed(2)) : 0,
          return_pct: Number(portfolioSummary.goldReturnPct || 0),
          day_change_pct: 0.92
        });
      }

      // Dual-Sync: 1. Local Shared Bridge File
      fetch('/api/sync-portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          holdings: exportList,
          summary: {
            total_val_try: portfolioSummary.totalValTRY,
            total_val_usd: portfolioSummary.totalValUSD,
            total_cost_try: portfolioSummary.totalCostTRY,
            total_cost_usd: portfolioSummary.totalCostUSD,
            unrealized_profit_try: portfolioSummary.unrealizedProfitTRY,
            unrealized_profit_usd: portfolioSummary.unrealizedProfitUSD,
            realized_profit_try: portfolioSummary.realizedProfitTRY,
            realized_profit_usd: portfolioSummary.realizedProfitUSD,
            consolidated_profit_try: portfolioSummary.consolidatedProfitTRY,
            consolidated_profit_usd: portfolioSummary.consolidatedProfitUSD,
            day_pl_try: portfolioSummary.dayPLTRY,
            day_pl_usd: portfolioSummary.dayPLUSD
          },
          lastUpdated: new Date().toISOString()
        })
      }).catch(() => {});

      // Dual-Sync: 2. Cloud Firestore Realtime Sync
      try {
        setDoc(doc(db, 'h2b_terminal_sync', 'portfolio_summary'), {
          summary: {
            total_val_try: portfolioSummary.totalValTRY,
            total_val_usd: portfolioSummary.totalValUSD,
            total_cost_try: portfolioSummary.totalCostTRY,
            total_cost_usd: portfolioSummary.totalCostUSD,
            unrealized_profit_try: portfolioSummary.unrealizedProfitTRY,
            unrealized_profit_usd: portfolioSummary.unrealizedProfitUSD,
            realized_profit_try: portfolioSummary.realizedProfitTRY,
            realized_profit_usd: portfolioSummary.realizedProfitUSD,
            consolidated_profit_try: portfolioSummary.consolidatedProfitTRY,
            consolidated_profit_usd: portfolioSummary.consolidatedProfitUSD,
            day_pl_try: portfolioSummary.dayPLTRY,
            day_pl_usd: portfolioSummary.dayPLUSD
          },
          lastUpdated: new Date().toISOString()
        }, { merge: true }).catch(() => {});
      } catch (e) {}
    }, 1000);

    return () => clearTimeout(timeout);
  }, [portfolioSummary, gramGoldPrice, usdtry]);

  // 4. CRUD Actions interacting with Firestore
  const addHolding = async (holdingData) => {
    try {
      const inputTicker = (holdingData.ticker || '').toUpperCase().trim();
      const cleanInput = inputTicker.replace('.IS', '').replace('-USD', '');
      const docId = inputTicker.replace(/[\/\.]/g, '_');

      // Check if this holding already exists in the portfolio (matching ticker or clean ticker)
      const existing = holdings.find(h => {
        const hTicker = (h.ticker || '').toUpperCase();
        const hClean = hTicker.replace('.IS', '').replace('-USD', '');
        return hTicker === inputTicker || hClean === cleanInput;
      });

      const addedShares = parseFloat(String(holdingData.shares).replace(',', '.')) || 0;
      const addedPrice = parseFloat(String(holdingData.avg_cost).replace(',', '.')) || 0;

      if (addedShares <= 0 || addedPrice <= 0) {
        showToast('Geçersiz adet veya maliyet!', '⚠️');
        return;
      }

      if (existing) {
        // Position Accumulation: Calculate weighted average cost
        const existingShares = Number(existing.shares) || 0;
        const existingCost = Number(existing.avg_cost) || 0;
        const newTotalShares = existingShares + addedShares;
        const newWeightedCost = newTotalShares > 0
          ? ((existingShares * existingCost) + (addedShares * addedPrice)) / newTotalShares
          : addedPrice;

        const targetId = existing.id || docId;
        await setDoc(doc(db, 'holdings', targetId), {
          ...existing,
          ...holdingData,
          id: targetId,
          shares: newTotalShares,
          avg_cost: Math.round(newWeightedCost * 10000) / 10000,
          updated_at: new Date().toISOString()
        }, { merge: true });

        // Optimistic UI state & cache update
        setHoldings(prev => {
          const updated = prev.map(h => {
            if (h.id === targetId || (h.ticker || '').toUpperCase() === inputTicker) {
              return {
                ...h,
                ...holdingData,
                shares: newTotalShares,
                avg_cost: Math.round(newWeightedCost * 10000) / 10000,
                updated_at: new Date().toISOString()
              };
            }
            return h;
          });
          try {
            localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(updated));
            syncSharedPortfolioBridge(updated);
          } catch (e) {}
          return updated;
        });

        const sym = holdingData.currency === 'USD' ? '$' : '₺';
        showToast(`${inputTicker} alımı işlendi! Yeni Toplam: ${newTotalShares.toLocaleString('tr-TR', { maximumFractionDigits: 6 })} adet (Yeni Ort. Maliyet: ${sym}${newWeightedCost.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })})`, '📈', 5000);
      } else {
        // Brand new asset
        const newHoldingObj = {
          ...holdingData,
          id: docId,
          ticker: inputTicker,
          shares: addedShares,
          avg_cost: addedPrice,
          updated_at: new Date().toISOString()
        };
        await setDoc(doc(db, 'holdings', docId), newHoldingObj);

        // Optimistic UI state & cache update with strict deduplication
        setHoldings(prev => {
          const alreadyExists = prev.some(h => 
            h.id === docId || 
            (h.ticker || '').toUpperCase() === inputTicker ||
            (h.clean_ticker || '').toUpperCase() === (newHoldingObj.clean_ticker || '').toUpperCase()
          );
          let updated;
          if (alreadyExists) {
            updated = prev.map(h => 
              (h.id === docId || (h.ticker || '').toUpperCase() === inputTicker) ? { ...h, ...newHoldingObj } : h
            );
          } else {
            updated = [...prev, newHoldingObj];
          }
          try {
            localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(updated));
            syncSharedPortfolioBridge(updated);
          } catch (e) {}
          return updated;
        });
        showToast(`${inputTicker} portföye başarıyla eklendi!`, '✅');
      }
    } catch (err) {
      console.error('addHolding error:', err);
      showToast(`Pozisyon eklenirken hata: ${err.message}`, '⚠️');
    }
  };

  const updateHolding = async (docId, holdingData) => {
    try {
      const shares = parseFloat(String(holdingData.shares).replace(',', '.'));
      const avg_cost = parseFloat(String(holdingData.avg_cost).replace(',', '.'));
      await setDoc(doc(db, 'holdings', docId), {
        ...holdingData,
        shares,
        avg_cost,
        updated_at: new Date().toISOString()
      }, { merge: true });

      // Optimistic UI state & cache update
      setHoldings(prev => {
        const updated = prev.map(h => (h.id === docId || (h.ticker || '').toUpperCase() === (holdingData.ticker || docId).toUpperCase() ? { ...h, ...holdingData, shares, avg_cost } : h));
        try {
          localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(updated));
          syncSharedPortfolioBridge(updated);
        } catch (e) {}
        return updated;
      });
      showToast(`${holdingData.ticker || docId} güncellendi!`, '✅');
    } catch (err) {
      console.error('updateHolding error:', err);
      showToast(`Güncelleme hatası: ${err.message}`, '⚠️');
    }
  };

  const deleteHolding = async (docId) => {
    try {
      await deleteDoc(doc(db, 'holdings', docId));

      // Optimistic UI state & cache update
      setHoldings(prev => {
        const updated = prev.filter(h => h.id !== docId && (h.ticker || '').toUpperCase() !== docId.toUpperCase());
        try {
          localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(updated));
          syncSharedPortfolioBridge(updated);
        } catch (e) {}
        return updated;
      });
      showToast(`Varlık başarıyla silindi!`, '🗑️');
    } catch (err) {
      console.error('deleteHolding error:', err);
      showToast(`Silme hatası: ${err.message}`, '⚠️');
    }
  };

  // Automated Sell Execution: calculates realized P/L and logs to ledger
  const sellHolding = async (holding, sharesSold, sellPrice, sellCurrency = 'TRY', commission = 0) => {
    const qty = parseFloat(String(sharesSold).replace(',', '.'));
    const p = parseFloat(String(sellPrice).replace(',', '.'));
    const comm = parseFloat(String(commission).replace(',', '.')) || 0;
    if (!qty || qty <= 0 || !p || p <= 0) {
      showToast('Geçersiz satış adedi veya fiyatı!', '⚠️');
      return;
    }

    try {
      const isSellUSD = sellCurrency === 'USD';
      const isCostUSD = holding.currency === 'USD' || (holding.cost_rate && Number(holding.cost_rate) > 1.5) || holding.isHoldingUSD;
      
      // Total gross proceeds
      const grossProceedsTRY = isSellUSD ? (qty * p * usdtry) : (qty * p);
      const grossProceedsUSD = grossProceedsTRY / usdtry;

      // Commission in TRY & USD (e.g. 1.5 USD for US stocks or custom)
      const commissionTRY = isSellUSD ? (comm * usdtry) : comm;
      const commissionUSD = isSellUSD ? comm : (usdtry > 0 ? commissionTRY / usdtry : 0);

      // Net proceeds after commission
      const proceedsTRY = Math.max(0, grossProceedsTRY - commissionTRY);
      const proceedsUSD = Math.max(0, grossProceedsUSD - commissionUSD);

      // Cost basis of sold shares
      const costRate = Number(holding.cost_rate) > 1.5 ? Number(holding.cost_rate) : usdtry;
      const costTRY = isCostUSD ? (qty * (holding.avg_cost || 0) * costRate) : (qty * (holding.avg_cost || 0));
      const costUSD = costTRY / costRate;

      // Realized Profit (Net of commission)
      const realizedPL_TRY = proceedsTRY - costTRY;
      const realizedPL_USD = proceedsUSD - costUSD;
      const returnPct = costTRY > 0 ? (realizedPL_TRY / costTRY) * 100 : 0;

      // Holding duration calculation (if buy_date or created_at exists)
      const rawBuyDate = holding.buy_date || holding.created_at || holding.updated_at || null;
      let holdingDays = null;
      if (rawBuyDate) {
        const buyMs = new Date(rawBuyDate).getTime();
        if (Number.isFinite(buyMs)) {
          holdingDays = Math.max(1, Math.round((Date.now() - buyMs) / (1000 * 60 * 60 * 24)));
        }
      }

      const tradeId = Date.now();
      const tradeItem = {
        id: tradeId,
        date: new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        ticker: holding.ticker,
        name: holding.name || holding.ticker,
        type: holding.type || 'Hisse',
        action: qty >= (holding.shares || 0) ? 'Tam Satış' : 'Kısmi Satış',
        shares: qty,
        avg_cost: holding.avg_cost,
        sell_price: p,
        currency: sellCurrency,
        holding_currency: holding.currency || 'TRY',
        exchange_rate: usdtry,
        gross_proceeds_try: Math.round(grossProceedsTRY * 100) / 100,
        gross_proceeds_usd: Math.round(grossProceedsUSD * 100) / 100,
        commission_try: Math.round(commissionTRY * 100) / 100,
        commission_usd: Math.round(commissionUSD * 100) / 100,
        commission: comm,
        total_proceeds_try: Math.round(proceedsTRY * 100) / 100,
        total_proceeds_usd: Math.round(proceedsUSD * 100) / 100,
        realized_pl_try: Math.round(realizedPL_TRY * 100) / 100,
        realized_pl_usd: Math.round(realizedPL_USD * 100) / 100,
        realized_return_pct: Math.round(returnPct * 100) / 100,
        buy_date: rawBuyDate,
        holding_days: holdingDays,
        note: `${holding.ticker} ${qty >= (holding.shares || 0) ? 'Tam' : 'Kısmi'} Satış (${sellCurrency})${comm > 0 ? ` • Komisyon: ${isSellUSD ? '$' : '₺'}${comm}` : ''}`
      };

      // 1. Record in trade ledger (Firestore)
      await setDoc(doc(db, 'trade_ledger', String(tradeId)), tradeItem);

      // 2. Identify the holding document safely and calculate remaining shares
      const targetDocId = holding.id || (holding.ticker ? holding.ticker.replace(/[\/\.]/g, '_').toUpperCase() : null);
      const remainingShares = Math.max(0, (Number(holding.shares) || 0) - qty);

      if (targetDocId) {
        if (remainingShares <= 0.00001) {
          try {
            await deleteDoc(doc(db, 'holdings', targetDocId));
          } catch (e) {}
          showToast(`${holding.ticker} pozisyonu tamamen kapatıldı ve Kâr Defterine işlendi!`, '📜');
        } else {
          await setDoc(doc(db, 'holdings', targetDocId), {
            shares: remainingShares,
            updated_at: new Date().toISOString()
          }, { merge: true });
          showToast(`${holding.ticker} kısmi satışı yapıldı (+₺${tradeItem.realized_pl_try.toLocaleString('tr-TR')})!`, '✅');
        }
      }

      // 3. OPTIMISTIC IN-MEMORY & LOCAL STORAGE SYNC:
      // Guarantee instant reactivity across all portfolio tables with zero latency!
      setHoldings(prev => {
        let updated;
        if (remainingShares <= 0.00001) {
          updated = prev.filter(h => h.id !== targetDocId && (h.ticker || '').toUpperCase() !== (holding.ticker || '').toUpperCase());
        } else {
          updated = prev.map(h => {
            if (h.id === targetDocId || (h.ticker || '').toUpperCase() === (holding.ticker || '').toUpperCase()) {
              return { ...h, shares: remainingShares, updated_at: new Date().toISOString() };
            }
            return h;
          });
        }
        try {
          localStorage.setItem('bloomberg_cached_holdings', JSON.stringify(updated));
          syncSharedPortfolioBridge(updated);
        } catch (e) {}
        return updated;
      });

      setTradeLedger(prev => {
        const updated = [tradeItem, ...prev.filter(t => t.id !== tradeItem.id)];
        try {
          localStorage.setItem('bloomberg_cached_ledger', JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

    } catch (err) {
      console.error('SellHolding error:', err);
      showToast(`Satış kaydedilirken hata oluştu: ${err.message}`, '⚠️');
    }
  };

  const deleteTrade = async (tradeId) => {
    await deleteDoc(doc(db, 'trade_ledger', String(tradeId)));
    setTradeLedger(prev => {
      const updated = prev.filter(t => String(t.id) !== String(tradeId));
      try { localStorage.setItem('bloomberg_cached_ledger', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });
    showToast('İşlem kaydı silindi!', '🗑️');
  };

  // Gold & PPF Actions
  const addGoldPurchase = async (grams, buyPriceTRY, note = '') => {
    const id = Date.now();
    await setDoc(doc(db, 'gold_purchases', String(id)), {
      id,
      date: new Date().toLocaleDateString('tr-TR'),
      grams: Number(grams),
      buy_price_try: Number(buyPriceTRY),
      note: note || `${grams}g Gram Altın Alımı`
    });
    showToast(`${grams}g Gram Altın kaydı eklendi!`, '👑');
  };

  const deleteGoldPurchase = async (id) => {
    await deleteDoc(doc(db, 'gold_purchases', String(id)));
    showToast('Altın alım kaydı silindi!', '🗑️');
  };

  const updatePpfBalance = async (balanceTRY) => {
    await setDoc(doc(db, 'allocation', 'current'), {
      ...allocation,
      ppf_balance_try: Number(balanceTRY),
      last_updated: new Date().toISOString()
    }, { merge: true });
    showToast(`PPF bakiyesi ₺${Number(balanceTRY).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} olarak güncellendi!`, '🛡️');
  };

  const updateCashBalance = async (tryAmt, usdAmt) => {
    const cleanTRY = Math.max(0, parseFloat(String(tryAmt).replace(',', '.')) || 0);
    const cleanUSD = Math.max(0, parseFloat(String(usdAmt).replace(',', '.')) || 0);
    await setDoc(doc(db, 'allocation', 'current'), {
      ...allocation,
      cash_try: cleanTRY,
      cash_usd: cleanUSD,
      last_updated: new Date().toISOString()
    }, { merge: true });
    showToast(`Serbest Nakit güncellendi: ₺${cleanTRY.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} / $${cleanUSD.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}`, '💵');
  };

  const transferToShield = async (amountTRY, destination = 'ppf') => {
    const amt = parseFloat(amountTRY);
    if (!amt || amt <= 0) return;

    if (destination === 'ppf') {
      const curBal = Number(allocation.ppf_balance_try) || 0;
      await updatePpfBalance(curBal + amt);
      showToast(`₺${amt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} PPF Kuru Barut tamponuna aktarıldı!`, '🛡️');
    } else if (destination === 'cash_try' || destination === 'cash') {
      const curTRY = Number(allocation.cash_try) || 0;
      const curUSD = Number(allocation.cash_usd) || 0;
      await updateCashBalance(curTRY + amt, curUSD);
      showToast(`₺${amt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} Serbest Nakit (TL) alım gücüne aktarıldı!`, '💵');
    } else if (destination === 'cash_usd') {
      const curTRY = Number(allocation.cash_try) || 0;
      const curUSD = Number(allocation.cash_usd) || 0;
      const amtUSD = usdtry > 0 ? (amt / usdtry) : 0;
      await updateCashBalance(curTRY, curUSD + amtUSD);
      showToast(`$${amtUSD.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} Serbest Nakit (USD) alım gücüne aktarıldı!`, '💵');
    } else {
      const pGold = gramGoldPrice > 0 ? gramGoldPrice : 6600.0;
      const grams = Math.round((amt / pGold) * 100) / 100;
      await addGoldPurchase(grams, pGold, 'Kâr Realizasyonundan Altına Aktarım');
      showToast(`₺${amt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ile ${grams}g Altın portföye eklendi!`, '🥇');
    }
  };

  // 100% Cloud Standalone JSON Backup Export & Import (Zero Excel Dependency)
  const exportBackup = () => {
    try {
      const backupData = {
        app: 'Hakan Genç Bloomberg Terminal',
        version: '2.0.0',
        exported_at: new Date().toISOString(),
        holdings,
        goldPurchases,
        allocation,
        tradeLedger,
        settings
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadAnchor.setAttribute('download', `Bloomberg_Terminal_Yedek_${dateStr}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showToast('Portföy yedeği JSON olarak başarıyla indirildi!', '💾');
    } catch (err) {
      showToast(`Yedekleme hatası: ${err.message}`, '⚠️');
    }
  };

  const importBackup = async (jsonData) => {
    try {
      if (!jsonData || typeof jsonData !== 'object') throw new Error('Geçersiz JSON dosyası');

      // 1. Restore holdings
      if (Array.isArray(jsonData.holdings)) {
        for (const h of jsonData.holdings) {
          const docId = (h.ticker || h.id).replace(/[\/\.]/g, '_').toUpperCase();
          await setDoc(doc(db, 'holdings', docId), {
            ...h,
            ticker: (h.ticker || docId).toUpperCase(),
            shares: Number(h.shares),
            avg_cost: Number(h.avg_cost),
            updated_at: new Date().toISOString()
          });
        }
      }

      // 2. Restore gold purchases
      if (Array.isArray(jsonData.goldPurchases)) {
        for (const g of jsonData.goldPurchases) {
          await setDoc(doc(db, 'gold_purchases', String(g.id || Date.now())), g);
        }
      }

      // 3. Restore allocation
      if (jsonData.allocation) {
        await setDoc(doc(db, 'allocation', 'current'), jsonData.allocation);
      }

      // 4. Restore trade ledger
      if (Array.isArray(jsonData.tradeLedger)) {
        for (const t of jsonData.tradeLedger) {
          await setDoc(doc(db, 'trade_ledger', String(t.id || Date.now())), t);
        }
      }

      showToast('Yedek başarıyla Firestore bulut veritabanına geri yüklendi!', '✅');
    } catch (err) {
      showToast(`Geri yükleme hatası: ${err.message}`, '⚠️');
    }
  };

  // --- SMART PRICE & TRAILING STOP ALERT ENGINE ---
  const resolveAlertLivePrice = useCallback((alert) => {
    const raw = (alert.ticker || '').toUpperCase().trim();
    if (raw === 'GRAM_ALTIN' || raw === 'GRAM ALTIN') return Number(gramGoldPrice) || 0;
    const clean = raw.replace('.IS', '').replace('-USD', '');
    const candidates = [
      raw,
      TICKER_MAP[raw],
      alert.currency === 'TRY' ? `${clean}.IS` : clean,
      clean,
      `${clean}.IS`,
      `${clean}-USD`
    ].filter(Boolean);

    for (const c of candidates) {
      const q = marketQuotes[c];
      if (q && Number(q.price) > 0) {
        return Number(q.price);
      }
    }
    const matchingHolding = (portfolioSummary?.enrichedHoldings || []).find(
      h => (h.ticker || '').toUpperCase() === raw || (h.ticker || '').toUpperCase().replace('.IS', '') === clean
    );
    if (matchingHolding?.curPrice > 0) return Number(matchingHolding.curPrice);
    return 0;
  }, [marketQuotes, gramGoldPrice, portfolioSummary]);

  const evaluatedAlerts = useMemo(() => {
    return (priceAlerts || []).map(a => {
      const livePrice = resolveAlertLivePrice(a);
      const isTrailing = a.condition === 'trailing';
      const trailPct = Number(a.trailPct) || 8;
      const storedHigh = Number(a.highWaterMark) || Number(a.entryPrice) || livePrice || 0;
      const effectiveHigh = isTrailing && livePrice > storedHigh ? livePrice : storedHigh;
      const triggerPrice = isTrailing
        ? Number((effectiveHigh * (1 - trailPct / 100)).toFixed(4))
        : Number(a.targetPrice) || 0;

      let isTriggered = false;
      let distancePct = 0;

      if (livePrice > 0 && triggerPrice > 0) {
        if (a.condition === 'above') {
          isTriggered = livePrice >= triggerPrice;
          distancePct = ((triggerPrice - livePrice) / livePrice) * 100;
        } else {
          // 'below', 'stop', 'trailing'
          isTriggered = livePrice <= triggerPrice;
          distancePct = ((livePrice - triggerPrice) / livePrice) * 100;
        }
      }

      return {
        ...a,
        livePrice,
        effectiveHigh,
        triggerPrice,
        distancePct,
        isTriggered: !a.muted && isTriggered,
        rawConditionMet: isTriggered
      };
    });
  }, [priceAlerts, resolveAlertLivePrice]);

  // Auto-update trailing stop high-water marks & trigger sound/toast notifications
  useEffect(() => {
    evaluatedAlerts.forEach(a => {
      // 1. Update highWaterMark upward when trailing stop sees a new high
      if (a.condition === 'trailing' && a.livePrice > (Number(a.highWaterMark) || 0) * 1.002) {
        const nextHigh = Number(a.livePrice.toFixed(4));
        setPriceAlerts(prev => {
          const updated = prev.map(item => item.id === a.id ? { ...item, highWaterMark: nextHigh } : item);
          try { localStorage.setItem('bloomberg_price_alerts_v1', JSON.stringify(updated)); } catch (e) {}
          return updated;
        });
        try {
          setDoc(doc(db, 'price_alerts', a.id), { highWaterMark: nextHigh }, { merge: true }).catch(() => {});
        } catch (e) {}
      }

      // 2. Fire session notification once per newly triggered active alert
      if (a.isTriggered && !notifiedAlertIdsRef.current.has(a.id)) {
        notifiedAlertIdsRef.current.add(a.id);
        const sym = a.currency === 'TRY' ? '₺' : '$';
        const condLabel = a.condition === 'above' ? 'Hedef Fiyat Aşıldı' : a.condition === 'trailing' ? `İz Süren Stop (-%${a.trailPct}) Tetiklendi` : a.condition === 'stop' ? 'Stop-Loss Tetiklendi' : 'Alım Fırsatı Bölgesinde';
        showToast(`🔔 ${a.ticker}: ${condLabel}! (${sym}${Number(a.livePrice).toFixed(2)})`, a.condition === 'stop' || a.condition === 'trailing' ? '🚨' : '🎯', 6000);
        playAlertChime();
      }
    });
  }, [evaluatedAlerts, showToast, playAlertChime]);

  const addPriceAlert = useCallback(async (alertInput) => {
    const id = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ticker = (alertInput.ticker || '').toUpperCase().trim();
    if (!ticker) return;
    const newAlert = {
      id,
      ticker,
      currency: alertInput.currency || 'USD',
      condition: alertInput.condition || 'above', // 'above' | 'below' | 'stop' | 'trailing'
      targetPrice: Number(alertInput.targetPrice) || 0,
      trailPct: Number(alertInput.trailPct) || 8,
      highWaterMark: Number(alertInput.highWaterMark) || Number(alertInput.currentPrice) || 0,
      note: (alertInput.note || '').trim(),
      muted: false,
      createdAt: Date.now()
    };

    setPriceAlerts(prev => {
      const next = [newAlert, ...prev.filter(p => p.id !== id)];
      try { localStorage.setItem('bloomberg_price_alerts_v1', JSON.stringify(next)); } catch (e) {}
      return next;
    });

    try {
      await setDoc(doc(db, 'price_alerts', id), newAlert);
    } catch (e) {}

    showToast(`${ticker} için akıllı alarm kuruldu!`, '🔔');
  }, [showToast]);

  const deletePriceAlert = useCallback(async (id) => {
    notifiedAlertIdsRef.current.delete(id);
    setPriceAlerts(prev => {
      const next = prev.filter(p => p.id !== id);
      try { localStorage.setItem('bloomberg_price_alerts_v1', JSON.stringify(next)); } catch (e) {}
      return next;
    });
    try {
      await deleteDoc(doc(db, 'price_alerts', id));
    } catch (e) {}
    showToast('Alarm silindi.', '🗑️');
  }, [showToast]);

  const toggleAlertMute = useCallback(async (id) => {
    let nextMuted = false;
    setPriceAlerts(prev => {
      const next = prev.map(p => {
        if (p.id === id) {
          nextMuted = !p.muted;
          return { ...p, muted: nextMuted };
        }
        return p;
      });
      try { localStorage.setItem('bloomberg_price_alerts_v1', JSON.stringify(next)); } catch (e) {}
      return next;
    });
    if (!nextMuted) {
      notifiedAlertIdsRef.current.delete(id);
    }
    try {
      await setDoc(doc(db, 'price_alerts', id), { muted: nextMuted }, { merge: true });
    } catch (e) {}
  }, []);

  // --- PER-POSITION INVESTMENT THESIS & EXIT PLAN JOURNAL ---
  const savePositionThesis = useCallback(async (rawTicker, thesisData) => {
    const key = (rawTicker || '').toUpperCase().trim().replace('.IS', '').replace('-USD', '');
    if (!key) return;
    const payload = {
      id: key,
      ticker: (rawTicker || key).toUpperCase().trim(),
      buyThesis: (thesisData.buyThesis || '').trim(),
      exitPlan: (thesisData.exitPlan || '').trim(),
      horizon: thesisData.horizon || 'Orta Vade (6-12 Ay)',
      conviction: thesisData.conviction || 'Yüksek',
      targetPrice: thesisData.targetPrice ? Number(thesisData.targetPrice) : null,
      stopPrice: thesisData.stopPrice ? Number(thesisData.stopPrice) : null,
      updatedAt: new Date().toISOString()
    };

    setPositionTheses(prev => {
      const next = { ...prev, [key]: payload };
      try { localStorage.setItem('bloomberg_position_theses_v1', JSON.stringify(next)); } catch (e) {}
      return next;
    });

    try {
      await setDoc(doc(db, 'position_theses', key), payload, { merge: true });
    } catch (e) {}

    showToast(`${key} yatırım tezi ve çıkış planı kaydedildi!`, '📓');
  }, [showToast]);

  const deletePositionThesis = useCallback(async (rawTicker) => {
    const key = (rawTicker || '').toUpperCase().trim().replace('.IS', '').replace('-USD', '');
    if (!key) return;
    setPositionTheses(prev => {
      const next = { ...prev };
      delete next[key];
      try { localStorage.setItem('bloomberg_position_theses_v1', JSON.stringify(next)); } catch (e) {}
      return next;
    });
    try {
      await deleteDoc(doc(db, 'position_theses', key));
    } catch (e) {}
    showToast(`${key} yatırım tezi silindi.`, '🗑️');
  }, [showToast]);

  const value = {
    holdings,
    goldPurchases,
    allocation,
    tradeLedger,
    settings,
    loading,
    marketQuotes,
    usdtry,
    gramGoldPrice,
    lastMarketUpdate,
    isUpdatingMarket,
    fetchMarketData,
    fetchSingleQuote,
    activeTab,
    setActiveTab,
    lastNavigatedFrom,
    setLastNavigatedFrom,
    top10MarketFilter,
    setTop10MarketFilter,
    top10StyleFilter,
    setTop10StyleFilter,
    top10Search,
    setTop10Search,
    modelPortfolioSelectedMarket,
    setModelPortfolioSelectedMarket,
    currentCurrency,
    setCurrentCurrency,
    theme,
    setTheme,
    toast,
    showToast,
    portfolioSummary,
    // Smart Alerts & Investment Journal
    priceAlerts,
    evaluatedAlerts,
    alertSoundEnabled,
    setAlertSoundEnabled,
    addPriceAlert,
    deletePriceAlert,
    toggleAlertMute,
    positionTheses,
    savePositionThesis,
    deletePositionThesis,
    // Actions
    addHolding,
    updateHolding,
    deleteHolding,
    sellHolding,
    deleteTrade,
    addGoldPurchase,
    deleteGoldPurchase,
    updatePpfBalance,
    updateCashBalance,
    transferToShield,
    exportBackup,
    importBackup
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};
