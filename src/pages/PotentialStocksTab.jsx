import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Rocket, Search, Plus, Table, LayoutGrid, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

function formatMarketCap(val, currency = 'USD') {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const sym = currency === 'TRY' ? '₺' : '$';
  if (val >= 1e12) return `${sym}${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `${sym}${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `${sym}${(val / 1e6).toFixed(0)}M`;
  return `${sym}${Number(val).toLocaleString('tr-TR')}`;
}

function formatPct(val, showPlus = false) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const num = Number(val);
  const prefix = showPlus && num > 0 ? '+' : '';
  return `${prefix}%${num.toFixed(1)}`;
}

export default function PotentialStocksTab({ onOpenAddModal, onSelectStockForAnalysis }) {
  const { marketQuotes = {}, holdings = [] } = useApp();

  const [market, setMarket] = useState('US'); // 'US' | 'BIST'
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all'); // 'all' | 'dip_hunter' | 'high_growth' | 'high_upside' | 'semiconductor' | 'ai_hardware' | 'ai_software' | 'biotech'
  const [sortBy, setSortBy] = useState('GROWTH'); // 'GROWTH' | 'UPSIDE' | 'DIP' | 'ROIC'
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [screenerData, setScreenerData] = useState({ us_stocks: [], bist_stocks: [], scanned_at: null });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const portfolioTickers = useMemo(() => {
    return new Set(
      (holdings || []).map(h => (h.ticker || h.symbol || '').replace('.IS', '').toUpperCase())
    );
  }, [holdings]);

  const fetchLiveGrowthScreener = useCallback(async (force = false) => {
    try {
      if (force) setRefreshing(true);
      else setLoading(true);
      const res = await fetch(`/api/market?type=screener${force ? '&force=1' : ''}`);
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success') {
          setScreenerData({
            us_stocks: json.us_stocks || [],
            bist_stocks: json.bist_stocks || [],
            scanned_at: json.scanned_at || new Date().toISOString()
          });
        }
      }
    } catch (e) {
      console.warn('PotentialStocks live fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveGrowthScreener(false);
  }, [fetchLiveGrowthScreener]);

  const rawUniverse = market === 'US' ? screenerData.us_stocks : screenerData.bist_stocks;

  const enrichedStocks = useMemo(() => {
    return (rawUniverse || []).map(s => {
      const clean = (s.ticker || '').replace('.IS', '').toUpperCase();
      const q = marketQuotes[s.ticker] || marketQuotes[`${clean}.IS`] || marketQuotes[clean];
      const livePrice = q && q.price > 0 ? Number(q.price) : s.price;
      const liveChangePct = q && typeof q.changePct === 'number' ? Number(q.changePct) : s.change_pct;

      const high52 = s.high_52w;
      const dist52wPct = (high52 != null && high52 > 0 && livePrice > 0)
        ? Number((((livePrice - high52) / high52) * 100).toFixed(1))
        : s.dist_52w_high_pct;

      const analystTarget = s.analyst_target;
      const analystUpsidePct = (analystTarget != null && analystTarget > 0 && livePrice > 0)
        ? Number((((analystTarget - livePrice) / livePrice) * 100).toFixed(1))
        : s.analyst_upside_pct;

      const isDip = (dist52wPct !== null && dist52wPct <= -15) || (analystUpsidePct !== null && analystUpsidePct >= 25);
      const isHighGrowth = (s.rev_growth_pct !== null && s.rev_growth_pct >= 15) || (s.eps_growth_pct !== null && s.eps_growth_pct >= 20);
      const isHighUpside = analystUpsidePct !== null && analystUpsidePct >= 15;

      return {
        ...s,
        livePrice,
        liveChangePct,
        dist52wPct,
        analystUpsidePct,
        isDip,
        isHighGrowth,
        isHighUpside
      };
    });
  }, [rawUniverse, marketQuotes]);

  const filteredStocks = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = enrichedStocks.filter(s => {
      const matchSearch =
        !q ||
        s.ticker.toLowerCase().includes(q) ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.sector || '').toLowerCase().includes(q);

      if (!matchSearch) return false;
      if (selectedCategory === 'all') return true;
      if (selectedCategory === 'dip_hunter') return s.isDip;
      if (selectedCategory === 'high_growth') return s.isHighGrowth;
      if (selectedCategory === 'high_upside') return s.isHighUpside;
      return s.category === selectedCategory;
    });

    list.sort((a, b) => {
      if (sortBy === 'GROWTH') return (b.rev_growth_pct ?? -999) - (a.rev_growth_pct ?? -999);
      if (sortBy === 'UPSIDE') return (b.analystUpsidePct ?? -999) - (a.analystUpsidePct ?? -999);
      if (sortBy === 'DIP') return (a.dist52wPct ?? 999) - (b.dist52wPct ?? 999); // deepest pullback first
      if (sortBy === 'ROIC') return (b.roic_pct ?? b.roe_pct ?? -999) - (a.roic_pct ?? a.roe_pct ?? -999);
      return 0;
    });

    return list;
  }, [enrichedStocks, search, selectedCategory, sortBy]);

  const formattedScanTime = useMemo(() => {
    if (!screenerData.scanned_at) return 'Canlı Bağlantı...';
    try {
      return new Date(screenerData.scanned_at).toLocaleString('tr-TR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return screenerData.scanned_at;
    }
  }, [screenerData.scanned_at]);

  const categories = [
    { id: 'all', label: 'Tüm Taranan Evren', count: enrichedStocks.length },
    { id: 'high_growth', label: '🚀 Yüksek Büyüme (Ciro ≥ %15)', count: enrichedStocks.filter(s => s.isHighGrowth).length },
    { id: 'high_upside', label: '🎯 Analist Hedef Potansiyeli (≥ +%15)', count: enrichedStocks.filter(s => s.isHighUpside).length },
    { id: 'dip_hunter', label: '📉 52H Zirveden İskontolu (≤ -%15)', count: enrichedStocks.filter(s => s.isDip).length }
  ];

  return (
    <div className="tab-pane-content" style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingBottom: '40px' }}>
      {/* HEADER */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(15, 23, 42, 0.96) 55%, rgba(16, 185, 129, 0.1) 100%)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        borderRadius: '14px',
        padding: '20px 24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ maxWidth: '760px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <span style={{
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#000',
                fontWeight: 900,
                fontSize: '0.72rem',
                padding: '4px 10px',
                borderRadius: '6px'
              }}>
                %100 CANLI YAHOO FINANCE VERİSİ • STATİK HEDEF FİYAT İÇERMEZ
              </span>
              <span style={{
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#34d399',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '6px'
              }}>
                📅 Son Canlı Tarama: {formattedScanTime}
              </span>
            </div>

            <h2 style={{ margin: '0 0 6px 0', fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Rocket size={22} style={{ color: '#fbbf24' }} />
              <span>Canlı Büyüme, Analist Hedef Potansiyeli & 52H Dip Radarı</span>
            </h2>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8', lineHeight: 1.5 }}>
              Tüm büyüme oranları (<strong>Yıllık Gelir & HBK Artışı</strong>), <strong>52 Haftalık Zirveden Uzaklık (%)</strong> ve <strong>Wall Street Analist Ortalama Hedef Fiyatları</strong> doğrudan Yahoo Finance canlı API'sinden anlık hesaplanır.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end' }}>
            <div style={{
              display: 'flex',
              background: 'rgba(15, 23, 42, 0.9)',
              padding: '4px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.1)'
            }}>
              <button
                onClick={() => setMarket('US')}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: market === 'US' ? 'linear-gradient(135deg, #3b82f6, #2563eb)' : 'transparent',
                  color: market === 'US' ? '#fff' : '#94a3b8',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer'
                }}
              >
                🇺🇸 Wall Street ({screenerData.us_stocks?.length || 0})
              </button>
              <button
                onClick={() => setMarket('BIST')}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: market === 'BIST' ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 'transparent',
                  color: market === 'BIST' ? '#fff' : '#94a3b8',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer'
                }}
              >
                🇹🇷 Borsa İstanbul ({screenerData.bist_stocks?.length || 0})
              </button>
            </div>

            <button
              onClick={() => fetchLiveGrowthScreener(true)}
              disabled={refreshing || loading}
              style={{
                background: 'rgba(245, 158, 11, 0.18)',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                color: '#fbbf24',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <RefreshCw size={13} />
              <span>{refreshing ? 'Yenileniyor...' : 'Canlı Verileri Yenile'}</span>
            </button>
          </div>
        </div>

        {/* FILTER & SORT BAR */}
        <div style={{
          marginTop: '16px',
          paddingTop: '14px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: selectedCategory === cat.id ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                  background: selectedCategory === cat.id ? 'rgba(245, 158, 11, 0.2)' : 'rgba(15, 23, 42, 0.65)',
                  color: selectedCategory === cat.id ? '#fbbf24' : '#cbd5e1',
                  fontWeight: selectedCategory === cat.id ? 800 : 600,
                  fontSize: '0.76rem',
                  cursor: 'pointer'
                }}
              >
                {cat.label} ({cat.count})
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: 8, color: '#64748b' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Hisse veya sektör ara..."
                style={{
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  padding: '5px 10px 5px 28px',
                  color: '#fff',
                  fontSize: '0.76rem',
                  width: '170px'
                }}
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: '8px',
                padding: '6px 10px',
                color: '#e2e8f0',
                fontSize: '0.76rem',
                fontWeight: 700
              }}
            >
              <option value="GROWTH">Sırala: Gelir Büyümesi (YoY %)</option>
              <option value="UPSIDE">Sırala: Analist Hedef Potansiyeli (%)</option>
              <option value="DIP">Sırala: 52H Zirveden En Çok Düşenler (%)</option>
              <option value="ROIC">Sırala: ROIC % (Sermaye Getirisi)</option>
            </select>

            <div style={{ display: 'flex', background: 'rgba(15, 23, 42, 0.9)', borderRadius: '8px', padding: '2px', border: '1px solid rgba(255,255,255,0.1)' }}>
              <button
                onClick={() => setViewMode('cards')}
                style={{
                  padding: '5px 9px',
                  borderRadius: '6px',
                  border: 'none',
                  background: viewMode === 'cards' ? 'rgba(59, 130, 246, 0.25)' : 'transparent',
                  color: viewMode === 'cards' ? '#60a5fa' : '#94a3b8',
                  cursor: 'pointer'
                }}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                onClick={() => setViewMode('table')}
                style={{
                  padding: '5px 9px',
                  borderRadius: '6px',
                  border: 'none',
                  background: viewMode === 'table' ? 'rgba(59, 130, 246, 0.25)' : 'transparent',
                  color: viewMode === 'table' ? '#60a5fa' : '#94a3b8',
                  cursor: 'pointer'
                }}
              >
                <Table size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{
          padding: '48px 20px',
          textAlign: 'center',
          background: 'rgba(15, 23, 42, 0.75)',
          borderRadius: '14px',
          border: '1px solid rgba(255,255,255,0.08)',
          color: '#94a3b8'
        }}>
          ⏳ Canlı Yahoo Finance Büyüme & Analist Hedef Verileri Yükleniyor...
        </div>
      ) : viewMode === 'cards' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(430px, 1fr))', gap: '16px' }}>
          {filteredStocks.map((s) => {
            const sym = s.currency === 'TRY' ? '₺' : '$';
            const cleanTicker = (s.ticker || '').replace('.IS', '');
            const isHeld = portfolioTickers.has(cleanTicker);

            return (
              <div
                key={s.ticker}
                style={{
                  background: 'rgba(15, 23, 42, 0.88)',
                  border: '1px solid rgba(255,255,255,0.09)',
                  borderRadius: '14px',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        onClick={() => onSelectStockForAnalysis && onSelectStockForAnalysis(s.ticker)}
                        style={{ fontSize: '1.15rem', fontWeight: 900, color: '#f8fafc', cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        {s.ticker}
                      </span>
                      <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', fontWeight: 700 }}>
                        {s.sector}
                      </span>
                      {isHeld && (
                        <span style={{ fontSize: '0.65rem', padding: '2px 7px', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24', fontWeight: 800 }}>
                          💼 PORTFÖYÜMDE
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '2px' }}>
                      {s.name} • Piyasa Değeri: <strong style={{ color: '#e2e8f0' }}>{formatMarketCap(s.market_cap, s.currency)}</strong>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.08rem', fontWeight: 900, color: '#fff', fontFamily: 'monospace' }}>
                      {s.livePrice != null ? `${sym}${Number(s.livePrice).toFixed(2)}` : '—'}
                    </div>
                    {s.liveChangePct != null && (
                      <div style={{ fontSize: '0.75rem', fontWeight: 800, color: s.liveChangePct >= 0 ? '#10b981' : '#ef4444' }}>
                        {s.liveChangePct >= 0 ? '+' : ''}{s.liveChangePct.toFixed(2)}%
                      </div>
                    )}
                  </div>
                </div>

                {/* 6 REAL METRICS */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(6, 1fr)',
                  gap: '6px',
                  background: 'rgba(2, 6, 23, 0.55)',
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.05)'
                }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>GELİR BÜY.</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: s.rev_growth_pct >= 15 ? '#38bdf8' : '#cbd5e1', marginTop: '2px' }}>
                      {formatPct(s.rev_growth_pct, true)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>HBK BÜY.</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: s.eps_growth_pct >= 15 ? '#10b981' : '#cbd5e1', marginTop: '2px' }}>
                      {formatPct(s.eps_growth_pct, true)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>ANALİST HEDEF</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: '#f8fafc', marginTop: '2px' }}>
                      {s.analyst_target != null ? `${sym}${s.analyst_target}` : '—'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>POTANSİYEL</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: s.analystUpsidePct >= 15 ? '#10b981' : s.analystUpsidePct < 0 ? '#ef4444' : '#fbbf24', marginTop: '2px' }}>
                      {formatPct(s.analystUpsidePct, true)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>52H ZİRVE FARK</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: s.dist52wPct <= -15 ? '#fbbf24' : '#cbd5e1', marginTop: '2px' }}>
                      {formatPct(s.dist52wPct)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700 }}>ROIC %</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 900, color: s.roic_pct >= 20 ? '#10b981' : '#cbd5e1', marginTop: '2px' }}>
                      {formatPct(s.roic_pct)}
                    </div>
                  </div>
                </div>

                {/* FOOTER */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: '#94a3b8' }}>
                  <div>
                    52H Zirve: <strong>{s.high_52w != null ? `${sym}${s.high_52w}` : '—'}</strong> • İleri F/K: <strong>{s.forward_pe != null ? `${s.forward_pe}x` : '—'}</strong> • FCF Marjı: <strong>{formatPct(s.fcf_margin_pct)}</strong>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    {onOpenAddModal && (
                      <button
                        onClick={() => onOpenAddModal(s.ticker)}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '6px',
                          border: '1px solid rgba(59, 130, 246, 0.4)',
                          background: 'rgba(59, 130, 246, 0.15)',
                          color: '#60a5fa',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <Plus size={12} /> Ekle
                      </button>
                    )}
                    <button
                      onClick={() => onSelectStockForAnalysis && onSelectStockForAnalysis(s.ticker)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: '1px solid rgba(16, 185, 129, 0.4)',
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#34d399',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Bilanço & DCF →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '18px', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>Hisse</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Canlı Fiyat</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Piyasa Değeri</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', color: '#38bdf8' }}>Gelir Büy. (YoY)</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>HBK Büy. (YoY)</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Analist Hedef</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', color: '#34d399' }}>Potansiyel %</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', color: '#fbbf24' }}>52H Zirve Fark</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>ROIC %</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>FCF Marjı %</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>İleri F/K</th>
              </tr>
            </thead>
            <tbody>
              {filteredStocks.map(s => {
                const sym = s.currency === 'TRY' ? '₺' : '$';
                return (
                  <tr
                    key={s.ticker}
                    onClick={() => onSelectStockForAnalysis && onSelectStockForAnalysis(s.ticker)}
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '10px 8px', fontWeight: 800, color: '#fff' }}>
                      {s.ticker} <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 500 }}>{s.name}</span>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 800, color: '#fff' }}>
                      {s.livePrice != null ? `${sym}${Number(s.livePrice).toFixed(2)}` : '—'}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', color: '#cbd5e1' }}>
                      {formatMarketCap(s.market_cap, s.currency)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: s.rev_growth_pct >= 15 ? '#38bdf8' : '#cbd5e1' }}>
                      {formatPct(s.rev_growth_pct, true)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: s.eps_growth_pct >= 15 ? '#10b981' : '#cbd5e1' }}>
                      {formatPct(s.eps_growth_pct, true)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: '#f8fafc' }}>
                      {s.analyst_target != null ? `${sym}${s.analyst_target}` : '—'}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: s.analystUpsidePct >= 15 ? '#10b981' : '#cbd5e1' }}>
                      {formatPct(s.analystUpsidePct, true)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: s.dist52wPct <= -15 ? '#fbbf24' : '#94a3b8' }}>
                      {formatPct(s.dist52wPct)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: s.roic_pct >= 20 ? '#10b981' : '#cbd5e1' }}>
                      {formatPct(s.roic_pct)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', color: '#cbd5e1' }}>
                      {formatPct(s.fcf_margin_pct)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', color: '#f8fafc' }}>
                      {s.forward_pe != null ? `${s.forward_pe}x` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
