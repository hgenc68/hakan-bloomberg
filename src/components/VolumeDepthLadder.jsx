import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Layers, Activity, ShieldCheck } from 'lucide-react';

function fmtLot(n) {
  if (n == null || isNaN(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`;
}

function fmtMoney(n, sym = '₺') {
  if (n == null || isNaN(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(0)}K`;
  return `${sign}${sym}${abs.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`;
}

function CvdSparkline({ series }) {
  if (!Array.isArray(series) || series.length < 3) return null;
  const w = 320;
  const h = 68;
  const vals = series.map(p => p.cvd);
  const minV = Math.min(...vals, 0);
  const maxV = Math.max(...vals, 0);
  const span = (maxV - minV) || 1;
  const padY = 8;

  const mapX = (idx) => 6 + (idx / (series.length - 1)) * (w - 12);
  const mapY = (v) => padY + ((maxV - v) / span) * (h - padY * 2);

  const zeroY = mapY(0);
  const zeroPct = Math.max(0, Math.min(100, (zeroY / h) * 100));
  const points = series.map((p, i) => `${mapX(i).toFixed(1)},${mapY(p.cvd).toFixed(1)}`).join(' ');
  const last = series[series.length - 1];
  const lastPositive = last.cvd >= 0;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 68, display: 'block' }}>
      <defs>
        <linearGradient id="vpCvdStroke" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset={`${Math.max(0, zeroPct - 1)}%`} stopColor="#10b981" />
          <stop offset={`${Math.min(100, zeroPct + 1)}%`} stopColor="#ef4444" />
          <stop offset="100%" stopColor="#ef4444" />
        </linearGradient>
      </defs>
      <line x1="6" y1={zeroY} x2={w - 6} y2={zeroY} stroke="var(--border-bright)" strokeDasharray="3 3" strokeWidth="1" />
      <polyline points={points} fill="none" stroke="url(#vpCvdStroke)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={mapX(series.length - 1)} cy={mapY(last.cvd)} r="3.5" fill={lastPositive ? '#10b981' : '#ef4444'} />
    </svg>
  );
}

const RANGES = [
  { id: '1d', label: 'Gün İçi (5dk)' },
  { id: '5d', label: '5 Gün (5dk)' },
  { id: '1mo', label: '1 Ay (1S)' },
  { id: '3mo', label: '3 Ay (1G)' }
];

export default function VolumeDepthLadder({ ticker, compact = false }) {
  const [range, setRange] = useState('5d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async () => {
    if (!ticker) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`/api/market?type=volume_profile&symbol=${encodeURIComponent(ticker)}&range=${encodeURIComponent(range)}`);
      if (!resp.ok) throw new Error('Kademe hacim verisi alınamadı');
      const json = await resp.json();
      if (json?.status === 'success' && json.data) {
        setData(json.data);
      } else {
        throw new Error(json?.message || 'Veri bulunamadı');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [ticker, range]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const sym = data?.currency === 'TRY' ? '₺' : '$';
  const isPriceAbovePoc = data ? data.currentPrice >= data.pocPrice : true;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header Bar */}
      <div
        className="card"
        style={{
          padding: compact ? '10px 14px' : '12px 16px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--emerald)'
          }}>
            <Layers size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: 14, fontWeight: 900, color: 'var(--text-bright)' }}>
                {data?.symbol || ticker} — FİYAT KADEMESİ HACİM DAĞILIMI (VPVR)
              </span>
              <span className="nav-badge emerald" style={{ fontSize: 9, padding: '2px 7px' }}>
                ✓ GERÇEK EL DEĞİŞTİREN LOT (ÜCRETSİZ)
              </span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {data ? `${data.windowLabel} • ${data.candlesAnalyzed} gerçek mum analiz edildi • Sahte (spoofing) emir içermez` : 'Fiyat kademelerinde gerçekleşen alıcı/satıcı hacim duvarları'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="btn-group">
            {RANGES.map(r => (
              <button
                key={r.id}
                type="button"
                className={`btn-toggle ${range === r.id ? 'active' : ''}`}
                onClick={() => setRange(r.id)}
                style={{ fontSize: 10 }}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="chip-btn"
            onClick={loadProfile}
            disabled={loading}
            style={{ padding: '5px 8px' }}
            title="Hacim profilini yenile"
          >
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="card" style={{ padding: '44px 16px', textAlign: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
          <div className="loading-spinner" style={{ margin: '0 auto 10px auto' }} />
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--cyan)' }}>
            {ticker} için 16 kademeli gerçekleşmiş hacim profili hesaplanıyor...
          </div>
        </div>
      ) : error || !data ? (
        <div className="card" style={{ padding: '28px 16px', textAlign: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: 12 }}>
          ⚠️ {error || 'Bu enstrüman için hacim verisi bulunamadı.'}
        </div>
      ) : (
        <>
          {/* Top 4 KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            {/* KPI 1: Buy vs Sell Pressure */}
            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                ALICI / SATICI HACİM BASKISI
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
                <strong className="mono" style={{ fontSize: 16, color: 'var(--emerald)' }}>
                  %{data.buyPct} Alıcı
                </strong>
                <strong className="mono" style={{ fontSize: 13, color: 'var(--red)' }}>
                  %{data.sellPct} Satıcı
                </strong>
              </div>
              <div style={{ display: 'flex', height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 6, background: 'var(--bg-card-hover)' }}>
                <div style={{ width: `${data.buyPct}%`, background: '#10b981', transition: 'width 0.3s ease' }} />
                <div style={{ width: `${data.sellPct}%`, background: '#ef4444', transition: 'width 0.3s ease' }} />
              </div>
            </div>

            {/* KPI 2: Net Volume & Money Flow Delta */}
            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                NET PARA AKIŞI (HACİM DELTASI)
              </div>
              <div className="mono" style={{ fontSize: 17, fontWeight: 900, marginTop: 4, color: data.netDeltaTurnover >= 0 ? 'var(--emerald)' : 'var(--red)' }}>
                {data.netDeltaTurnover >= 0 ? '+' : ''}{fmtMoney(data.netDeltaTurnover, sym)}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                Net Lot: {data.netDeltaVol >= 0 ? '+' : ''}{fmtLot(data.netDeltaVol)} • Toplam: {fmtMoney(data.totalTurnover, sym)}
              </div>
            </div>

            {/* KPI 3: Point of Control (POC Wall) */}
            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--gold)' }}>
                🧱 ANA MALİYET DUVARI (POC)
              </div>
              <div className="mono" style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-bright)', marginTop: 4 }}>
                {sym}{data.pocPrice.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, marginTop: 3, color: isPriceAbovePoc ? 'var(--emerald)' : 'var(--red)' }}>
                {isPriceAbovePoc ? '🟢 Fiyat Duvarın Üstünde (Destek)' : '🔴 Fiyat Duvarın Altında (Direnç)'}
              </div>
            </div>

            {/* KPI 4: 70% Value Area */}
            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)' }}>
                🎯 KURUMSAL DEĞER BÖLGESİ (%70 VA)
              </div>
              <div className="mono" style={{ fontSize: 15, fontWeight: 900, color: 'var(--cyan)', marginTop: 5 }}>
                {sym}{data.valPrice.toFixed(2)} — {sym}{data.vahPrice.toFixed(2)}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>
                Toplam hacmin %70&apos;inin döndüğü ana denge koridoru
              </div>
            </div>
          </div>

          {/* Main 16-Level Kademe Ladder Table */}
          <div className="card" style={{ padding: '14px 16px', background: 'var(--bg-card)', border: '1px solid var(--border)', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-bright)' }}>
                🪜 16 KADEMELİ GERÇEKLEŞMİŞ HACİM MERDİVENİ (Yüksekten Düşüğe)
              </span>
              <div style={{ display: 'flex', gap: 12, fontSize: 10, color: 'var(--text-muted)' }}>
                <span><strong style={{ color: '#10b981' }}>■</strong> Alıcı Ağırlıklı Hacim</span>
                <span><strong style={{ color: '#ef4444' }}>■</strong> Satıcı Ağırlıklı Hacim</span>
                <span><strong style={{ color: 'var(--gold)' }}>🧱 POC:</strong> En Yoğun Kademe</span>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, fontFamily: 'var(--font-mono)' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: 9.5 }}>
                  <th style={{ padding: '6px 8px', textAlign: 'left' }}>FİYAT KADEMESİ</th>
                  <th style={{ padding: '6px 8px', textAlign: 'left', width: '40%' }}>GERÇEKLEŞEN ALICI / SATICI HACİM BAR</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>TOPLAM LOT</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>İŞLEM HACMİ</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>NET DELTA</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>BÖLGE</th>
                </tr>
              </thead>
              <tbody>
                {data.levels.map(lvl => {
                  const rowBg = lvl.isCurrent
                    ? 'rgba(2, 132, 199, 0.12)'
                    : lvl.isPoc
                      ? 'rgba(245, 158, 11, 0.10)'
                      : lvl.inValueArea
                        ? 'var(--bg-card-hover)'
                        : 'transparent';

                  return (
                    <tr
                      key={lvl.index}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        background: rowBg
                      }}
                    >
                      <td style={{ padding: '6px 8px', fontWeight: lvl.isCurrent || lvl.isPoc ? 900 : 700, color: lvl.isCurrent ? 'var(--cyan)' : 'var(--text-bright)', whiteSpace: 'nowrap' }}>
                        {sym}{lvl.low.toFixed(2)} – {sym}{lvl.high.toFixed(2)}
                      </td>

                      <td style={{ padding: '6px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{
                            flex: 1,
                            height: 12,
                            background: 'var(--bg-card-hover)',
                            borderRadius: 3,
                            overflow: 'hidden',
                            border: '1px solid var(--border)'
                          }}>
                            <div style={{
                              width: `${Math.max(2, lvl.shareOfMaxPct)}%`,
                              height: '100%',
                              display: 'flex'
                            }}>
                              <div style={{ width: `${lvl.buySharePct}%`, background: '#10b981' }} title={`Alıcı: %${lvl.buySharePct}`} />
                              <div style={{ width: `${100 - lvl.buySharePct}%`, background: '#ef4444' }} title={`Satıcı: %${(100 - lvl.buySharePct).toFixed(1)}`} />
                            </div>
                          </div>
                          <span style={{ fontSize: 9.5, color: 'var(--text-muted)', width: 34, textAlign: 'right' }}>
                            %{lvl.buySharePct.toFixed(0)}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '6px 8px', textAlign: 'right', color: 'var(--text-main)', fontWeight: 700 }}>
                        {fmtLot(lvl.totalVol)}
                      </td>

                      <td style={{ padding: '6px 8px', textAlign: 'right', color: 'var(--text-muted)' }}>
                        {fmtMoney(lvl.turnover, sym)}
                      </td>

                      <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 800, color: lvl.netDelta >= 0 ? 'var(--emerald)' : 'var(--red)' }}>
                        {lvl.netDelta >= 0 ? '+' : ''}{fmtLot(lvl.netDelta)}
                      </td>

                      <td style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          {lvl.isCurrent && (
                            <span style={{ fontSize: 8.5, fontWeight: 900, padding: '1px 5px', borderRadius: 3, background: 'var(--cyan)', color: '#ffffff' }}>
                              📍 CANLI ({sym}{data.currentPrice.toFixed(2)})
                            </span>
                          )}
                          {lvl.isPoc && (
                            <span style={{ fontSize: 8.5, fontWeight: 900, padding: '1px 5px', borderRadius: 3, background: 'var(--gold)', color: '#ffffff' }}>
                              🧱 POC
                            </span>
                          )}
                          {!lvl.isPoc && !lvl.isCurrent && lvl.inValueArea && (
                            <span style={{ fontSize: 8.5, fontWeight: 700, color: 'var(--text-muted)' }}>VA</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bottom Row: CVD Sparkline + Algorithmic Board Diagnosis */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-bright)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Activity size={13} className="text-cyan" />
                  <span>KÜMÜLATİF HACİM DELTASI (CVD EĞRİSİ)</span>
                </span>
                <span className="mono" style={{ fontSize: 10, fontWeight: 800, color: data.netDeltaVol >= 0 ? 'var(--emerald)' : 'var(--red)' }}>
                  {data.netDeltaVol >= 0 ? '+' : ''}{fmtLot(data.netDeltaVol)} Lot
                </span>
              </div>
              <CvdSparkline series={data.cvdSeries} />
            </div>

            <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-card)', border: `1px solid ${data.signal.color}` }}>
              <div style={{ fontSize: 11.5, fontWeight: 900, color: data.signal.color, marginBottom: 4 }}>
                {data.signal.label}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-main)', lineHeight: 1.5 }}>
                {data.signal.desc}
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 6, fontStyle: 'italic' }}>
                * Lisanslı BIST Düzey 2 bekleyen emir defteri yerine, gerçekleşmiş 5dk/1S/1G mum hacimlerinden hesaplanan gerçek el değiştirme kademeleridir.
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
