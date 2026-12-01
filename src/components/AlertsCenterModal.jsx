import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Bell,
  BellOff,
  Plus,
  Trash2,
  X,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  Activity,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

const CONDITION_META = {
  above: {
    label: '🎯 Hedef / Kâr Al (>=)',
    short: 'Hedef Kâr Al',
    color: 'var(--emerald)',
    bg: 'rgba(16, 185, 129, 0.12)',
    desc: 'Fiyat belirlenen seviyenin ÜZERİNE çıktığında uyarır (örn. BYDNR 18 TL tepki satışı).'
  },
  below: {
    label: '🛒 Alım Fırsatı / Destek (<=)',
    short: 'Alım Fırsatı',
    color: 'var(--cyan)',
    bg: 'rgba(2, 132, 199, 0.12)',
    desc: 'Fiyat belirlenen destek/fırsat bölgesinin ALTINA indiğinde uyarır (örn. GOOGL $282).'
  },
  stop: {
    label: '🛑 Sabit Stop-Loss (<=)',
    short: 'Stop-Loss',
    color: 'var(--red)',
    bg: 'rgba(239, 68, 68, 0.12)',
    desc: 'Sermayeyi korumak için fiyat belirlenen taban seviyenin altına kırarsa uyarır.'
  },
  trailing: {
    label: '📉 İz Süren Stop (% Zirveden)',
    short: 'İz Süren Stop',
    color: 'var(--gold)',
    bg: 'rgba(245, 158, 11, 0.12)',
    desc: 'Fiyat yükseldikçe zirveyi otomatik yukarı taşır; zirveden %X düşerse kârı kilitlemek için uyarır.'
  }
};

export default function AlertsCenterModal({ onClose, initialTicker = '' }) {
  const {
    evaluatedAlerts,
    alertSoundEnabled,
    setAlertSoundEnabled,
    addPriceAlert,
    deletePriceAlert,
    toggleAlertMute,
    portfolioSummary,
    marketQuotes,
    gramGoldPrice
  } = useApp();

  const holdings = portfolioSummary?.enrichedHoldings || [];

  const [ticker, setTicker] = useState(initialTicker ? String(initialTicker).toUpperCase() : '');
  const [currency, setCurrency] = useState('USD');
  const [condition, setCondition] = useState('trailing');
  const [targetPrice, setTargetPrice] = useState('');
  const [trailPct, setTrailPct] = useState('8');
  const [note, setNote] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'triggered'

  // Resolve current live price for input preview
  const previewLivePrice = useMemo(() => {
    const t = ticker.toUpperCase().trim();
    if (!t) return 0;
    if (t === 'GRAM_ALTIN') return Number(gramGoldPrice) || 0;
    const clean = t.replace('.IS', '').replace('-USD', '');
    const q = marketQuotes[t] || marketQuotes[`${clean}.IS`] || marketQuotes[clean] || marketQuotes[`${clean}-USD`];
    if (q?.price > 0) return Number(q.price);
    const h = holdings.find(x => (x.ticker || '').toUpperCase() === t || (x.ticker || '').toUpperCase().replace('.IS', '') === clean);
    return Number(h?.curPrice) || 0;
  }, [ticker, marketQuotes, holdings, gramGoldPrice]);

  const handleSelectHolding = (sym) => {
    if (!sym) return;
    const h = holdings.find(x => x.ticker === sym);
    setTicker(sym);
    if (h) {
      const isTry = h.currency === 'TRY' || sym.endsWith('.IS') || sym === 'GRAM_ALTIN';
      setCurrency(isTry ? 'TRY' : 'USD');
      if (h.curPrice > 0) {
        if (condition === 'above') setTargetPrice((h.curPrice * 1.12).toFixed(2));
        else if (condition === 'below' || condition === 'stop') setTargetPrice((h.curPrice * 0.92).toFixed(2));
      }
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const cleanSym = ticker.toUpperCase().trim();
    if (!cleanSym) return;
    if (condition !== 'trailing' && (!targetPrice || Number(targetPrice) <= 0)) return;
    await addPriceAlert({
      ticker: cleanSym,
      currency,
      condition,
      targetPrice: condition === 'trailing' ? 0 : parseFloat(String(targetPrice).replace(',', '.')),
      trailPct: condition === 'trailing' ? parseFloat(String(trailPct).replace(',', '.')) || 8 : 0,
      highWaterMark: previewLivePrice || parseFloat(String(targetPrice).replace(',', '.')) || 0,
      currentPrice: previewLivePrice,
      note
    });
    setTicker('');
    setTargetPrice('');
    setNote('');
  };

  const triggeredCount = evaluatedAlerts.filter(a => a.isTriggered).length;
  const visibleAlerts = filterMode === 'triggered'
    ? evaluatedAlerts.filter(a => a.isTriggered)
    : evaluatedAlerts;

  const symOf = (curr) => (curr === 'TRY' ? '₺' : '$');

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 740,
          width: '94vw',
          maxHeight: '88vh',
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
              background: triggeredCount > 0 ? 'rgba(239, 68, 68, 0.16)' : 'rgba(2, 132, 199, 0.14)',
              border: `1px solid ${triggeredCount > 0 ? 'var(--red)' : 'var(--cyan)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: triggeredCount > 0 ? 'var(--red)' : 'var(--cyan)'
            }}>
              <Bell size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: 'var(--text-bright)' }}>
                AKILLI FİYAT, DESTEK & İZ SÜREN STOP ALARM MERKEZİ
              </h3>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                Canlı fiyat akışıyla otomatik denetlenir • Zirve yükseldikçe iz süren stop kendini yukarı taşır
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="chip-btn"
              onClick={() => setAlertSoundEnabled(!alertSoundEnabled)}
              title="Sesli bildirim aç/kapat"
              style={{ fontSize: 10.5, padding: '4px 9px' }}
            >
              {alertSoundEnabled ? <Volume2 size={13} style={{ color: 'var(--emerald)' }} /> : <VolumeX size={13} style={{ color: 'var(--text-muted)' }} />}
              <span>{alertSoundEnabled ? 'Ses Açık' : 'Sessiz'}</span>
            </button>
            <button type="button" className="modal-close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Create Alert Card */}
          <form
            onSubmit={handleCreate}
            style={{
              background: 'var(--bg-card-hover)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-bright)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Plus size={14} style={{ color: 'var(--cyan)' }} />
                <span>YENİ AKILLI ALARM KUR</span>
              </span>

              {/* Quick Pick from Portfolio */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Portföyden Seç:</span>
                <select
                  onChange={(e) => handleSelectHolding(e.target.value)}
                  value=""
                  className="mini-select"
                  style={{ fontSize: 10.5, padding: '3px 8px', borderRadius: 5, border: '1px solid var(--border)' }}
                >
                  <option value="">-- Varlıklarım --</option>
                  {holdings.map(h => (
                    <option key={h.id || h.ticker} value={h.ticker}>
                      {h.ticker} ({h.currency === 'TRY' ? '₺' : '$'}{Number(h.curPrice || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  SEMBOL *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Örn: BE, GOOGL, TUPRS"
                  value={ticker}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase();
                    setTicker(v);
                    if (v.endsWith('.IS') || ['BYDNR', 'BIMAS', 'TUPRS', 'THYAO', 'ASELS', 'GRAM_ALTIN'].includes(v)) {
                      setCurrency('TRY');
                    } else if (v.length >= 2) {
                      setCurrency('USD');
                    }
                  }}
                  className="quant-input mono"
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                />
                {previewLivePrice > 0 && (
                  <div style={{ fontSize: 9.5, color: 'var(--cyan)', marginTop: 3, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                    Canlı: {symOf(currency)}{previewLivePrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  ALARM TİPİ
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="quant-input"
                  style={{ width: '100%', padding: '7px 8px', fontSize: 11.5 }}
                >
                  {Object.entries(CONDITION_META).map(([key, m]) => (
                    <option key={key} value={key}>{m.label}</option>
                  ))}
                </select>
              </div>

              {condition === 'trailing' ? (
                <div>
                  <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                    ZİRVEDEN ÇEKİLME (%)
                  </label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="40"
                      required
                      value={trailPct}
                      onChange={(e) => setTrailPct(e.target.value)}
                      className="quant-input mono"
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                    />
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="quant-input"
                      style={{ width: 64, padding: '7px 4px', fontSize: 11 }}
                    >
                      <option value="USD">$</option>
                      <option value="TRY">₺</option>
                    </select>
                  </div>
                  {previewLivePrice > 0 && Number(trailPct) > 0 && (
                    <div style={{ fontSize: 9.5, color: 'var(--gold)', marginTop: 3, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      İlk Stop: {symOf(currency)}{(previewLivePrice * (1 - Number(trailPct) / 100)).toFixed(2)}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                    TETİK FİYATI ({symOf(currency)}) *
                  </label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Örn: 185.00"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(e.target.value)}
                      className="quant-input mono"
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                    />
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="quant-input"
                      style={{ width: 64, padding: '7px 4px', fontSize: 11 }}
                    >
                      <option value="USD">$</option>
                      <option value="TRY">₺</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="Aksiyon notu (isteğe bağlı) — Örn: 500 lot tepki satışı yap / Kademeli %50 alım..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="quant-input"
                style={{ flex: 1, minWidth: 220, padding: '7px 10px', fontSize: 11.5 }}
              />
              <button
                type="submit"
                className="btn-primary"
                style={{
                  padding: '8px 16px',
                  fontSize: 11.5,
                  fontWeight: 800,
                  borderRadius: 6,
                  background: 'var(--cyan)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Bell size={13} />
                <span>Alarmı Kur</span>
              </button>
            </div>

            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              💡 {CONDITION_META[condition]?.desc}
            </div>
          </form>

          {/* Active & Triggered Alerts List */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-bright)' }}>
                  KURULU ALARMLAR ({evaluatedAlerts.length})
                </span>
                {triggeredCount > 0 && (
                  <span className="nav-badge rose" style={{ fontSize: 9.5, padding: '2px 7px' }}>
                    🚨 {triggeredCount} TETİKLENDİ
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className={`chip-btn ${filterMode === 'all' ? 'active' : ''}`}
                  onClick={() => setFilterMode('all')}
                  style={{ fontSize: 10, padding: '3px 8px' }}
                >
                  Tümü ({evaluatedAlerts.length})
                </button>
                <button
                  type="button"
                  className={`chip-btn ${filterMode === 'triggered' ? 'active' : ''}`}
                  onClick={() => setFilterMode('triggered')}
                  style={{ fontSize: 10, padding: '3px 8px' }}
                >
                  Tetiklenenler ({triggeredCount})
                </button>
              </div>
            </div>

            {visibleAlerts.length === 0 ? (
              <div style={{
                padding: '28px 16px',
                textAlign: 'center',
                background: 'var(--bg-card-hover)',
                border: '1px dashed var(--border)',
                borderRadius: 8,
                color: 'var(--text-muted)',
                fontSize: 11.5
              }}>
                {filterMode === 'triggered'
                  ? 'Şu an tetiklenmiş bir alarm bulunmuyor.'
                  : 'Henüz kurulu alarm yok. Yukarıdan BE iz süren stopu, GOOGL alım fırsatı veya BYDNR tepki hedefi kurabilirsiniz.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visibleAlerts.map(a => {
                  const meta = CONDITION_META[a.condition] || CONDITION_META.above;
                  const s = symOf(a.currency);
                  const isDanger = a.condition === 'stop' || a.condition === 'trailing';
                  return (
                    <div
                      key={a.id}
                      style={{
                        background: a.isTriggered
                          ? (isDanger ? 'rgba(239, 68, 68, 0.10)' : 'rgba(16, 185, 129, 0.10)')
                          : 'var(--bg-card-hover)',
                        border: `1px solid ${a.isTriggered ? (isDanger ? 'var(--red)' : 'var(--emerald)') : 'var(--border)'}`,
                        borderRadius: 8,
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        opacity: a.muted ? 0.55 : 1
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong className="mono" style={{ fontSize: 13.5, color: 'var(--text-bright)' }}>
                            {a.ticker}
                          </strong>
                          <span style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 4,
                            background: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.color}`
                          }}>
                            {meta.short}{a.condition === 'trailing' ? ` (-%${a.trailPct})` : ''}
                          </span>
                          {a.isTriggered && (
                            <span style={{
                              fontSize: 9.5,
                              fontWeight: 900,
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: isDanger ? 'var(--red)' : 'var(--emerald)',
                              color: '#ffffff'
                            }}>
                              {isDanger ? '🚨 TETİKLENDİ!' : '✅ HEDEF GELDİ!'}
                            </span>
                          )}
                          {a.muted && (
                            <span style={{ fontSize: 9.5, color: 'var(--text-muted)', fontWeight: 700 }}>
                              (Susturuldu)
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6, fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                          <span>
                            <span style={{ color: 'var(--text-muted)' }}>Canlı: </span>
                            <strong style={{ color: 'var(--text-bright)' }}>
                              {a.livePrice > 0 ? `${s}${a.livePrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '--'}
                            </strong>
                          </span>
                          <span>
                            <span style={{ color: 'var(--text-muted)' }}>Tetik: </span>
                            <strong style={{ color: meta.color }}>
                              {s}{Number(a.triggerPrice).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </strong>
                          </span>
                          {a.condition === 'trailing' && a.effectiveHigh > 0 && (
                            <span>
                              <span style={{ color: 'var(--text-muted)' }}>Zirve: </span>
                              <strong style={{ color: 'var(--text-bright)' }}>
                                {s}{Number(a.effectiveHigh).toFixed(2)}
                              </strong>
                            </span>
                          )}
                          {a.livePrice > 0 && a.triggerPrice > 0 && (
                            <span style={{
                              fontWeight: 700,
                              color: a.isTriggered ? (isDanger ? 'var(--red)' : 'var(--emerald)') : 'var(--text-muted)'
                            }}>
                              {a.isTriggered
                                ? 'Sınırda / Geçti'
                                : `Mesafe: %${Math.abs(a.distancePct).toFixed(1)}`}
                            </span>
                          )}
                        </div>

                        {a.note && (
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                            📝 {a.note}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => toggleAlertMute(a.id)}
                          title={a.muted ? 'Alarmı yeniden aktif et' : 'Alarmı sustur'}
                          style={{ padding: '4px 8px', fontSize: 10 }}
                        >
                          {a.muted ? <Bell size={12} /> : <BellOff size={12} />}
                          <span>{a.muted ? 'Aktif Et' : 'Sustur'}</span>
                        </button>
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => deletePriceAlert(a.id)}
                          title="Alarmı Sil"
                          style={{ padding: '4px 7px', color: 'var(--red)', borderColor: 'rgba(239,68,68,0.3)' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
