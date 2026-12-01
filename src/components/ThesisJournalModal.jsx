import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { BookOpen, X, Save, Trash2, Bell, Target, ShieldAlert } from 'lucide-react';

export default function ThesisJournalModal({ holding, onClose }) {
  const { positionTheses, savePositionThesis, deletePositionThesis, addPriceAlert } = useApp();

  const rawTicker = (holding?.ticker || '').toUpperCase().trim();
  const cleanKey = rawTicker.replace('.IS', '').replace('-USD', '');
  const existing = positionTheses?.[cleanKey] || positionTheses?.[rawTicker] || null;
  const isTRY = holding?.currency === 'TRY' || rawTicker.endsWith('.IS') || cleanKey === 'GRAM_ALTIN';
  const sym = isTRY ? '₺' : '$';

  const [buyThesis, setBuyThesis] = useState(existing?.buyThesis || '');
  const [exitPlan, setExitPlan] = useState(existing?.exitPlan || '');
  const [horizon, setHorizon] = useState(existing?.horizon || 'Orta Vade (6-12 Ay)');
  const [conviction, setConviction] = useState(existing?.conviction || 'Yüksek');
  const [targetPrice, setTargetPrice] = useState(existing?.targetPrice ? String(existing.targetPrice) : '');
  const [stopPrice, setStopPrice] = useState(existing?.stopPrice ? String(existing.stopPrice) : '');
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await savePositionThesis(cleanKey, {
        buyThesis,
        exitPlan,
        horizon,
        conviction,
        targetPrice: targetPrice ? parseFloat(String(targetPrice).replace(',', '.')) : null,
        stopPrice: stopPrice ? parseFloat(String(stopPrice).replace(',', '.')) : null
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncAlerts = async () => {
    const tNum = parseFloat(String(targetPrice).replace(',', '.'));
    const sNum = parseFloat(String(stopPrice).replace(',', '.'));
    const curP = Number(holding?.curPrice) || 0;
    if (tNum > 0) {
      await addPriceAlert({
        ticker: rawTicker,
        currency: isTRY ? 'TRY' : 'USD',
        condition: 'above',
        targetPrice: tNum,
        currentPrice: curP,
        note: `Tez Hedef Fiyatı: ${exitPlan ? exitPlan.slice(0, 60) : 'Kademeli kâr al'}`
      });
    }
    if (sNum > 0) {
      await addPriceAlert({
        ticker: rawTicker,
        currency: isTRY ? 'TRY' : 'USD',
        condition: 'stop',
        targetPrice: sNum,
        currentPrice: curP,
        note: `Tez Stop-Loss Sınırı: ${exitPlan ? exitPlan.slice(0, 60) : 'Pozisyon disiplini'}`
      });
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 620,
          width: '94vw',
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
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid var(--gold)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--gold)'
            }}>
              <BookOpen size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: 'var(--text-bright)' }}>
                📓 {rawTicker} — YATIRIM TEZİ & ÇIKIŞ PLANI GÜNLÜĞÜ
              </h3>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {holding?.name || rawTicker} • Ort. Maliyet: <strong className="mono">{sym}{Number(holding?.avg_cost || 0).toFixed(2)}</strong> • Canlı: <strong className="mono">{sym}{Number(holding?.curPrice || 0).toFixed(2)}</strong>
              </div>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                YATIRIM VADESİ
              </label>
              <select
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
                className="quant-input"
                style={{ width: '100%', padding: '7px 8px', fontSize: 11.5 }}
              >
                <option value="Kısa Vade / Swing">⚡ Kısa Vade / Swing (1-8 Hafta)</option>
                <option value="Orta Vade (6-12 Ay)">📈 Orta Vade (6-12 Ay)</option>
                <option value="Uzun Vade / Çekirdek">🏰 Uzun Vade / Çekirdek (2+ Yıl)</option>
                <option value="Kademeli Çıkış / Azaltım">⚖️ Kademeli Çıkış / Tepki Azaltımı</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                İNANÇ (CONVICTION) DERECESİ
              </label>
              <select
                value={conviction}
                onChange={(e) => setConviction(e.target.value)}
                className="quant-input"
                style={{ width: '100%', padding: '7px 8px', fontSize: 11.5 }}
              >
                <option value="Yüksek">🟢 Yüksek İnanç (Ana Kale)</option>
                <option value="Orta">🟡 Orta İnanç (Taktiksel)</option>
                <option value="İzleme / Azalt">🔴 İzleme / Kademeli Azalt</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--emerald)', display: 'block', marginBottom: 4 }}>
              ✅ NEDEN ALDIM? (ANA KATALİZÖR & REKABET AVANTAJI)
            </label>
            <textarea
              rows={3}
              placeholder={`Örn: ${cleanKey === 'BE' ? 'SpaceX 4.3 GW veri merkezi yakıt hücresi anlaşması + güçlü teknik kırılım.' : 'Güçlü nakit akışı, yüksek ROIC ve teknik destekten dönüş.'}`}
              value={buyThesis}
              onChange={(e) => setBuyThesis(e.target.value)}
              className="quant-input"
              style={{ width: '100%', padding: '8px 10px', fontSize: 12, lineHeight: 1.5, resize: 'vertical' }}
            />
          </div>

          <div>
            <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--red)', display: 'block', marginBottom: 4 }}>
              🛑 NE OLURSA SATARIM? (ÇIKIŞ, STOP & KÂR ALMA DİSİPLİNİ)
            </label>
            <textarea
              rows={3}
              placeholder="Örn: Trend HO(24/55) altında 2 gün kapanış yaparsa stop; +%30 kârda %50 kâr realizasyonu."
              value={exitPlan}
              onChange={(e) => setExitPlan(e.target.value)}
              className="quant-input"
              style={{ width: '100%', padding: '8px 10px', fontSize: 12, lineHeight: 1.5, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--emerald)', display: 'block', marginBottom: 4 }}>
                🎯 KÂR AL HEDEFİ ({sym}) — İsteğe Bağlı
              </label>
              <input
                type="number"
                step="any"
                placeholder="Örn: 260.00"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="quant-input mono"
                style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--red)', display: 'block', marginBottom: 4 }}>
                🛡️ STOP-LOSS SINIRI ({sym}) — İsteğe Bağlı
              </label>
              <input
                type="number"
                step="any"
                placeholder="Örn: 185.00"
                value={stopPrice}
                onChange={(e) => setStopPrice(e.target.value)}
                className="quant-input mono"
                style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
              />
            </div>
          </div>

          {existing?.updatedAt && (
            <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
              Son Güncelleme: {new Date(existing.updatedAt).toLocaleString('tr-TR')}
            </div>
          )}

          {/* Footer Buttons */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {existing && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={async () => {
                    await deletePositionThesis(cleanKey);
                    onClose();
                  }}
                  style={{ color: 'var(--red)', borderColor: 'rgba(239,68,68,0.3)', fontSize: 10.5, padding: '6px 10px' }}
                >
                  <Trash2 size={12} />
                  <span>Sil</span>
                </button>
              )}
              {(targetPrice || stopPrice) && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={handleSyncAlerts}
                  style={{ color: 'var(--gold)', borderColor: 'var(--gold)', fontSize: 10.5, padding: '6px 10px' }}
                >
                  <Bell size={12} />
                  <span>Hedef/Stopu Alarma Bağla</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="chip-btn" onClick={onClose} style={{ padding: '7px 12px', fontSize: 11 }}>
                İptal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary"
                style={{
                  padding: '7px 16px',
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
                <Save size={13} />
                <span>{isSaving ? 'Kaydediliyor...' : 'Tezi Kaydet'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
