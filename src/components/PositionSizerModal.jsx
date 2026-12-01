import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getTickerSector, SECTOR_DEFINITIONS } from '../data/sectorConfig';
import {
  Calculator,
  X,
  ShieldCheck,
  AlertTriangle,
  Bell,
  Plus,
  DollarSign,
  Target,
  TrendingUp
} from 'lucide-react';

export default function PositionSizerModal({ onClose, onOpenAddWithTicker, initialTicker = '' }) {
  const {
    portfolioSummary,
    marketQuotes,
    usdtry,
    addPriceAlert
  } = useApp();

  const rate = Number(usdtry) || 50.78;
  const totalPortfolioTRY = Number(portfolioSummary?.totalValTRY) || 135000;
  const totalPortfolioUSD = totalPortfolioTRY / rate;
  const holdings = portfolioSummary?.enrichedHoldings || [];

  const [ticker, setTicker] = useState(initialTicker ? String(initialTicker).toUpperCase() : 'GOOGL');
  const [market, setMarket] = useState('US'); // 'US' | 'BIST'
  const [entryPrice, setEntryPrice] = useState('');
  const [stopPrice, setStopPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [plannedAmount, setPlannedAmount] = useState('250'); // in native currency ($ or ₺)
  const [maxRiskPct, setMaxRiskPct] = useState(1.0); // % of total portfolio (1R)

  // Auto-resolve live price when ticker changes
  const liveQuote = useMemo(() => {
    const t = ticker.toUpperCase().trim();
    if (!t) return null;
    const clean = t.replace('.IS', '').replace('-USD', '');
    const q = marketQuotes[t] || marketQuotes[`${clean}.IS`] || marketQuotes[clean] || marketQuotes[`${clean}-USD`];
    return q?.price > 0 ? Number(q.price) : null;
  }, [ticker, marketQuotes]);

  const effectiveEntry = Number(String(entryPrice).replace(',', '.')) || liveQuote || (market === 'US' ? 200 : 335);
  const effectiveStop = Number(String(stopPrice).replace(',', '.')) || Number((effectiveEntry * 0.92).toFixed(2));
  const effectiveTarget = Number(String(targetPrice).replace(',', '.')) || Number((effectiveEntry * 1.25).toFixed(2));
  const amountNum = Number(String(plannedAmount).replace(',', '.')) || 0;

  const isUS = market === 'US';
  const sym = isUS ? '$' : '₺';

  // Core Institutional Pre-Trade Analytics
  const analysis = useMemo(() => {
    const commission = isUS ? 1.50 : 0; // Midas $1.50 fixed US commission
    const commissionPct = amountNum > 0 ? (commission / amountNum) * 100 : 0;

    let commStatus = { label: 'Kurumsal Optimal', color: 'var(--emerald)', bg: 'rgba(16, 185, 129, 0.12)', icon: '🟢' };
    if (isUS) {
      if (commissionPct > 1.5) {
        commStatus = { label: 'Verimsiz (Komisyon Yüksek!)', color: 'var(--red)', bg: 'rgba(239, 68, 68, 0.12)', icon: '🔴' };
      } else if (commissionPct > 0.75) {
        commStatus = { label: 'Kabul Edilebilir ($150–$200)', color: 'var(--gold)', bg: 'rgba(245, 158, 11, 0.12)', icon: '🟡' };
      }
    }

    const shares = effectiveEntry > 0 ? amountNum / effectiveEntry : 0;
    const stopDistPct = effectiveEntry > 0 ? ((effectiveEntry - effectiveStop) / effectiveEntry) * 100 : 0;
    const targetDistPct = effectiveEntry > 0 ? ((effectiveTarget - effectiveEntry) / effectiveEntry) * 100 : 0;
    const rrRatio = stopDistPct > 0 ? targetDistPct / stopDistPct : 0;

    // Max loss on planned trade (including entry + exit commission for US)
    const totalRoundTripComm = isUS ? 3.00 : 0;
    const plannedLossNative = shares * Math.max(0, effectiveEntry - effectiveStop) + totalRoundTripComm;
    const plannedLossTRY = isUS ? plannedLossNative * rate : plannedLossNative;
    const plannedLossPortPct = totalPortfolioTRY > 0 ? (plannedLossTRY / totalPortfolioTRY) * 100 : 0;

    // 1R Ideal Position Size based on maxRiskPct
    const allowedRiskTRY = totalPortfolioTRY * (maxRiskPct / 100);
    const allowedRiskNative = isUS ? allowedRiskTRY / rate : allowedRiskTRY;
    const idealAmountNative = stopDistPct > 0 ? (allowedRiskNative / (stopDistPct / 100)) : 0;
    const idealShares = effectiveEntry > 0 ? idealAmountNative / effectiveEntry : 0;

    // Portfolio Cap Simulation (Before -> After)
    const amountTRY = isUS ? amountNum * rate : amountNum;
    const newTotalTRY = totalPortfolioTRY + amountTRY;

    const cleanSym = ticker.toUpperCase().trim().replace('.IS', '').replace('-USD', '');
    const existing = holdings.find(h => (h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', '') === cleanSym);
    const existingValTRY = Number(existing?.valTRY) || 0;
    const beforeAssetPct = totalPortfolioTRY > 0 ? (existingValTRY / totalPortfolioTRY) * 100 : 0;
    const afterAssetPct = newTotalTRY > 0 ? ((existingValTRY + amountTRY) / newTotalTRY) * 100 : 0;

    // Sector Weight Simulation
    const sectorId = getTickerSector(cleanSym, 'Hisse');
    const sectorMeta = SECTOR_DEFINITIONS[sectorId] || { name: 'Diğer / Genel', targetCapPct: 15.0, icon: '📊' };
    const existingSectorValTRY = holdings
      .filter(h => getTickerSector((h.ticker || '').toUpperCase().replace('.IS', '').replace('-USD', ''), h.type) === sectorId)
      .reduce((acc, h) => acc + (Number(h.valTRY) || 0), 0);

    const beforeSectorPct = totalPortfolioTRY > 0 ? (existingSectorValTRY / totalPortfolioTRY) * 100 : 0;
    const afterSectorPct = newTotalTRY > 0 ? ((existingSectorValTRY + amountTRY) / newTotalTRY) * 100 : 0;

    return {
      commission,
      commissionPct,
      commStatus,
      shares,
      stopDistPct,
      targetDistPct,
      rrRatio,
      plannedLossNative,
      plannedLossTRY,
      plannedLossPortPct,
      idealAmountNative,
      idealShares,
      beforeAssetPct,
      afterAssetPct,
      sectorMeta,
      beforeSectorPct,
      afterSectorPct
    };
  }, [isUS, amountNum, effectiveEntry, effectiveStop, effectiveTarget, rate, totalPortfolioTRY, maxRiskPct, ticker, holdings]);

  const applyStopPreset = (pct) => {
    setStopPrice((effectiveEntry * (1 - pct / 100)).toFixed(2));
  };

  const applyIdealSize = () => {
    if (analysis.idealAmountNative > 0) {
      setPlannedAmount(String(Math.round(analysis.idealAmountNative)));
    }
  };

  const handleTickerChange = (val) => {
    const up = val.toUpperCase();
    setTicker(up);
    setEntryPrice('');
    setStopPrice('');
    setTargetPrice('');
    const isBist = up.endsWith('.IS') || ['TUPRS', 'THYAO', 'BIMAS', 'BYDNR', 'ASELS', 'FROTO', 'KCHOL', 'EREGL', 'SISE', 'MGROS', 'PGSUS', 'ASTOR'].includes(up);
    setMarket(isBist ? 'BIST' : 'US');
    setPlannedAmount(isBist ? '10000' : '250');
  };

  const handleQuickStopAlert = async () => {
    if (!ticker.trim() || effectiveStop <= 0) return;
    await addPriceAlert({
      ticker: ticker.toUpperCase().trim(),
      currency: isUS ? 'USD' : 'TRY',
      condition: 'stop',
      targetPrice: effectiveStop,
      currentPrice: effectiveEntry,
      note: `Alım Simülatörü 1R Stop-Loss (${sym}${effectiveStop.toFixed(2)})`
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 760,
          width: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-bright)',
          color: 'var(--text-main)'
        }}
      >
        {/* Header */}
        <div className="modal-header" style={{ borderBottom: '1px solid var(--border)', padding: '14px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid var(--emerald)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--emerald)'
            }}>
              <Calculator size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: 'var(--text-bright)' }}>
                ALIM ÖNCESİ "NE KADAR ALMALIYIM?" SİMÜLATÖRÜ
              </h3>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                Midas $1.50 Komisyon Verimliliği • 1R Risk Kuralı • Canlı Tekil & Sektör Tavanı Kontrolü
              </div>
            </div>
          </div>

          <button type="button" className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Input Grid */}
          <div style={{
            background: 'var(--bg-card-hover)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  HİSSE SEMBOLÜ
                </label>
                <input
                  type="text"
                  value={ticker}
                  onChange={(e) => handleTickerChange(e.target.value)}
                  placeholder="BE, GOOGL, TUPRS..."
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, fontWeight: 800 }}
                />
                {liveQuote && (
                  <div style={{ fontSize: 9.5, color: 'var(--cyan)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                    Canlı: {sym}{liveQuote.toFixed(2)}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  PİYASA & KOMİSYON
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`chip-btn ${isUS ? 'active' : ''}`}
                    onClick={() => { setMarket('US'); setPlannedAmount('250'); }}
                    style={{ flex: 1, justifyContent: 'center', fontSize: 10.5, padding: '7px 6px' }}
                  >
                    🇺🇸 ABD ($1.5)
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${!isUS ? 'active' : ''}`}
                    onClick={() => { setMarket('BIST'); setPlannedAmount('10000'); }}
                    style={{ flex: 1, justifyContent: 'center', fontSize: 10.5, padding: '7px 6px' }}
                  >
                    🇹🇷 BIST (0₺)
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  PLANLANAN ALIM ({sym})
                </label>
                <input
                  type="number"
                  step="any"
                  value={plannedAmount}
                  onChange={(e) => setPlannedAmount(e.target.value)}
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, fontWeight: 800 }}
                />
                <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                  ≈ {analysis.shares.toFixed(isUS ? 4 : 1)} adet
                </div>
              </div>

              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  MAKS. PORTFÖY RİSKİ (1R)
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[0.5, 1.0, 1.5, 2.0].map(r => (
                    <button
                      key={r}
                      type="button"
                      className={`chip-btn ${maxRiskPct === r ? 'active' : ''}`}
                      onClick={() => setMaxRiskPct(r)}
                      style={{ flex: 1, justifyContent: 'center', fontSize: 10, padding: '7px 4px' }}
                    >
                      %{r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  GİRİŞ FİYATI ({sym})
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder={String(effectiveEntry)}
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--red)' }}>
                    STOP-LOSS ({sym})
                  </label>
                  <div style={{ display: 'flex', gap: 3 }}>
                    {[5, 8, 10].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => applyStopPreset(p)}
                        style={{
                          fontSize: 8.5,
                          padding: '1px 4px',
                          borderRadius: 3,
                          border: '1px solid var(--border)',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-card)'
                        }}
                      >
                        -%{p}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  placeholder={String(effectiveStop)}
                  value={stopPrice}
                  onChange={(e) => setStopPrice(e.target.value)}
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--emerald)', display: 'block', marginBottom: 4 }}>
                  HEDEF FİYAT / TP ({sym})
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder={String(effectiveTarget)}
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                />
              </div>
            </div>
          </div>

          {/* 3-Card Diagnostic Dashboard */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            {/* Card 1: Commission Efficiency */}
            <div style={{
              background: analysis.commStatus.bg,
              border: `1px solid ${analysis.commStatus.color}`,
              borderRadius: 8,
              padding: 12
            }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                1. KOMİSYON VERİMLİLİĞİ
              </div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 900, color: analysis.commStatus.color, margin: '4px 0' }}>
                %{analysis.commissionPct.toFixed(2)}
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-bright)' }}>
                {analysis.commStatus.icon} {analysis.commStatus.label}
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 4 }}>
                {isUS
                  ? `Alış komisyonu $1.50 (Gidiş-dönüş $3.00). $150 altı alımlar verimsizdir.`
                  : `BIST işlemlerinde sabit komisyon yükü ihmal edilebilir düzeydedir.`}
              </div>
            </div>

            {/* Card 2: 1R Risk & Ideal Size */}
            <div style={{
              background: 'var(--bg-card-hover)',
              border: `1px solid ${analysis.plannedLossPortPct > maxRiskPct * 1.15 ? 'var(--red)' : 'var(--border)'}`,
              borderRadius: 8,
              padding: 12
            }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                2. 1R RİSK & İDEAL BÜYÜKLÜK
              </div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-bright)', margin: '4px 0' }}>
                {sym}{Math.round(analysis.idealAmountNative).toLocaleString('tr-TR')}
                <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-muted)', marginLeft: 5 }}>
                  (İdeal %{maxRiskPct} Risk)
                </span>
              </div>
              <div style={{ fontSize: 10.5, color: analysis.plannedLossPortPct > maxRiskPct * 1.15 ? 'var(--red)' : 'var(--emerald)', fontWeight: 700 }}>
                Stop Olursa Kayıp: -{sym}{analysis.plannedLossNative.toFixed(2)} (Portföyün %{analysis.plannedLossPortPct.toFixed(2)}'i)
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                <span style={{ fontSize: 10, fontWeight: 800, color: analysis.rrRatio >= 2 ? 'var(--emerald)' : 'var(--gold)' }}>
                  Ödül/Risk: 1 : {analysis.rrRatio.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={applyIdealSize}
                  className="chip-btn"
                  style={{ fontSize: 9.5, padding: '2px 7px' }}
                >
                  İdeal Tutarı Uygula
                </button>
              </div>
            </div>

            {/* Card 3: Portfolio & Sector Cap Preview */}
            <div style={{
              background: 'var(--bg-card-hover)',
              border: `1px solid ${analysis.afterAssetPct > 10 ? 'var(--red)' : 'var(--border)'}`,
              borderRadius: 8,
              padding: 12
            }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                3. CANLI TAVAN SİMÜLASYONU
              </div>
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 10.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Tekil Hisse Payı:</span>
                  <strong className="mono" style={{ color: analysis.afterAssetPct > 10 ? 'var(--red)' : analysis.afterAssetPct > 7.5 ? 'var(--gold)' : 'var(--emerald)' }}>
                    %{analysis.beforeAssetPct.toFixed(1)} ➔ %{analysis.afterAssetPct.toFixed(1)}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{analysis.sectorMeta.icon} {analysis.sectorMeta.shortName || analysis.sectorMeta.name}:</span>
                  <strong className="mono" style={{ color: analysis.afterSectorPct > (analysis.sectorMeta.targetCapPct || 15) ? 'var(--gold)' : 'var(--cyan)' }}>
                    %{analysis.beforeSectorPct.toFixed(1)} ➔ %{analysis.afterSectorPct.toFixed(1)}
                  </strong>
                </div>
                <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {analysis.afterAssetPct > 10
                    ? '🚨 Tekil hisse sert tavanı (%10) aşılıyor!'
                    : analysis.afterAssetPct > 7.5
                      ? '⚖️ İdeal %7.5 sınırının hafif üzerinde.'
                      : '✅ UCITS tekil varlık tavanı içinde güvenli.'}
                </div>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            paddingTop: 8,
            borderTop: '1px solid var(--border)'
          }}>
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              Portföy Büyüklüğü: <strong className="mono" style={{ color: 'var(--text-bright)' }}>₺{Math.round(totalPortfolioTRY).toLocaleString('tr-TR')} (${Math.round(totalPortfolioUSD).toLocaleString('tr-TR')})</strong>
            </span>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="chip-btn"
                onClick={handleQuickStopAlert}
                style={{ fontSize: 11, padding: '7px 12px', color: 'var(--gold)', borderColor: 'var(--gold)' }}
              >
                <Bell size={13} />
                <span>Bu Stop İçin Alarm Kur</span>
              </button>
              {onOpenAddWithTicker && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    onClose();
                    onOpenAddWithTicker(ticker.toUpperCase().trim());
                  }}
                  style={{
                    fontSize: 11,
                    padding: '7px 14px',
                    borderRadius: 6,
                    background: 'var(--emerald)',
                    color: '#ffffff',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  <Plus size={13} />
                  <span>Portföye Ekle ➔</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
