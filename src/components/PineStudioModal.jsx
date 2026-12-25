import React, { useState } from 'react';
import { X, Sparkles, Code2, Trash2, Check, Eye, EyeOff, Wrench, AlertTriangle, Settings } from 'lucide-react';
import { runCustomPineIndicator } from '../utils/pineEngine';

export default function PineStudioModal({
  isLight = false,
  candles = [],
  hknEnabled,
  onToggleHkn,
  hknOptions,
  onUpdateHknOptions,
  customIndicators = [],
  onSaveCustomIndicator,
  onToggleCustomIndicator,
  onDeleteCustomIndicator,
  onOpenIndicatorSettings,
  onClose
}) {
  const [pineCode, setPineCode] = useState('');
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileError, setCompileError] = useState('');
  const [compileSuccess, setCompileSuccess] = useState('');

  const handleCompile = async (e) => {
    e.preventDefault();
    const trimmed = pineCode.trim();
    if (trimmed.length < 15) {
      setCompileError('Lütfen geçerli bir Pine Script kodu yapıştırın.');
      return;
    }
    setIsCompiling(true);
    setCompileError('');
    setCompileSuccess('');

    try {
      const res = await fetch('/api/compile-pine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pineCode: trimmed })
      });
      const json = await res.json().catch(() => ({}));
      if (json?.status !== 'success' || !json.indicator?.jsBody) {
        throw new Error(json?.message || 'Pine Script derlenemedi.');
      }

      // Live dry-run validation against current candles before saving
      const defaultInputs = json.indicator.inputValues || {};
      const testRun = runCustomPineIndicator(json.indicator.jsBody, candles, defaultInputs);
      if (testRun.error) {
        throw new Error(`Çalıştırma doğrulama hatası: ${testRun.error}`);
      }
      if (testRun.plots.length === 0 && testRun.markers.length === 0 && testRun.boxes.length === 0) {
        throw new Error('Kod derlendi ancak grafikte çizilecek plot, kutu veya sinyal üretmedi.');
      }

      const newInd = {
        id: `pine_${Date.now()}`,
        name: json.indicator.name || 'Özel Pine İndikatör',
        overlay: json.indicator.overlay !== false,
        summary: json.indicator.summary || '',
        inputs: Array.isArray(json.indicator.inputs) ? json.indicator.inputs : [],
        inputValues: defaultInputs,
        styleOverrides: {},
        jsBody: json.indicator.jsBody,
        pineSource: trimmed.slice(0, 12000),
        enabled: true,
        plotCount: testRun.plots.length,
        createdAt: Date.now()
      };

      await onSaveCustomIndicator(newInd);
      setPineCode('');
      setCompileSuccess(`"${newInd.name}" başarıyla dönüştürüldü (${testRun.plots.length} seri, ${newInd.inputs.length} ayar) ve grafiğe eklendi! İstediğiniz kadar yeni Pine Script ekleyebilirsiniz.`);
    } catch (err) {
      setCompileError(err?.message || 'Derleme sırasında hata oluştu.');
    } finally {
      setIsCompiling(false);
    }
  };

  const bg = isLight ? '#ffffff' : '#090e1c';
  const subBg = isLight ? '#f8fafc' : '#050814';
  const border = isLight ? '#cbd5e1' : 'rgba(255,255,255,0.12)';
  const textBright = isLight ? '#0f172a' : '#f8fafc';
  const textMuted = isLight ? '#475569' : '#94a3b8';

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 740,
          maxHeight: '88vh',
          background: bg,
          border: `1px solid ${border}`,
          borderRadius: 12,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
          color: textBright
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 18px',
            borderBottom: `1px solid ${border}`
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'rgba(6, 182, 212, 0.15)',
                border: '1px solid rgba(6, 182, 212, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#06b6d4'
              }}
            >
              <Code2 size={17} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 900 }}>H₂B PINE SCRIPT STÜDYOSU & ÖZEL İNDİKATÖRLER</div>
              <div style={{ fontSize: 11, color: textMuted }}>
                TradingView Pine kodunuzu yapıştırın — AI anında yerel grafik motoruna dönüştürüp buluta kaydetsin.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ color: textMuted, padding: 6, cursor: 'pointer', background: 'transparent', border: 'none' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 1. Built-in Exact "Hkn Trading Toolkit" Section */}
          <div
            style={{
              background: subBg,
              border: `1px solid ${hknEnabled ? 'rgba(16, 185, 129, 0.45)' : border}`,
              borderRadius: 10,
              padding: 13
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Wrench size={15} style={{ color: '#10b981' }} />
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 800 }}>
                    Hkn Trading Toolkit <span style={{ fontSize: 10, color: '#10b981', marginLeft: 4 }}>✓ Pine v6 Birebir Yerleşik</span>
                  </div>
                  <div style={{ fontSize: 11, color: textMuted }}>
                    Büyük mum filtreli Pivot S/R ATR bölgeleri (otomatik Destek↔Direnç dönüşümü) + ROC(15) Düzeltme Kutuları.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => onOpenIndicatorSettings?.({ type: 'hkn' })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '5px 9px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: 'rgba(56, 189, 248, 0.14)',
                    color: '#38bdf8',
                    border: '1px solid rgba(56, 189, 248, 0.4)'
                  }}
                  title="Hkn Trading Toolkit Girdi & Renk Ayarları"
                >
                  <Settings size={12} /> Ayarlar
                </button>
                <button
                  type="button"
                  onClick={onToggleHkn}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 800,
                    cursor: 'pointer',
                    background: hknEnabled ? '#10b981' : 'transparent',
                    color: hknEnabled ? '#020617' : textMuted,
                    border: `1px solid ${hknEnabled ? '#10b981' : border}`
                  }}
                >
                  {hknEnabled ? 'AKTİF' : 'KAPALI'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', fontSize: 11.5 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hknOptions.showSr !== false}
                  onChange={e => onUpdateHknOptions({ ...hknOptions, showSr: e.target.checked })}
                />
                <span>Destek/Direnç Bölgeleri</span>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: textMuted }}>Pivot Periyot:</span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={hknOptions.srLen || 30}
                  onChange={e => onUpdateHknOptions({ ...hknOptions, srLen: Math.max(5, Math.min(60, Number(e.target.value) || 30)) })}
                  style={{ width: 52, padding: '2px 6px', borderRadius: 5, border: `1px solid ${border}`, background: bg, color: textBright, fontSize: 11.5 }}
                />
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(hknOptions.showCor)}
                  onChange={e => onUpdateHknOptions({ ...hknOptions, showCor: e.target.checked })}
                />
                <span>Düzeltme Kutuları (Mavi)</span>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: textMuted }}>Düzeltme %:</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={hknOptions.correctionPct || 5}
                  onChange={e => onUpdateHknOptions({ ...hknOptions, correctionPct: Math.max(1, Math.min(30, Number(e.target.value) || 5)) })}
                  style={{ width: 48, padding: '2px 6px', borderRadius: 5, border: `1px solid ${border}`, background: bg, color: textBright, fontSize: 11.5 }}
                />
              </label>
            </div>
          </div>

          {/* 2. Saved Custom Pine Indicators List */}
          {customIndicators.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: textMuted, letterSpacing: '0.05em' }}>
                KAYITLI ÖZEL PİNE İNDİKATÖRLERİNİZ ({customIndicators.length})
              </div>
              {customIndicators.map(ind => (
                <div
                  key={ind.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: subBg,
                    border: `1px solid ${ind.enabled ? 'rgba(6, 182, 212, 0.4)' : border}`
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: textBright }}>
                      {ind.name}
                      <span style={{ fontSize: 10, color: '#06b6d4', marginLeft: 6 }}>
                        {ind.overlay ? 'Üst Grafik' : 'Ölçekli Çizgi'} • {ind.plotCount || 1} seri
                      </span>
                    </div>
                    {ind.summary && <div style={{ fontSize: 11, color: textMuted, marginTop: 2 }}>{ind.summary}</div>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => onOpenIndicatorSettings?.({ type: 'custom', indicator: ind })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 8px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: 'rgba(192, 132, 252, 0.14)',
                        color: '#c084fc',
                        border: '1px solid rgba(192, 132, 252, 0.4)'
                      }}
                      title="Bu İndikatörün Ayarlarını Değiştir"
                    >
                      <Settings size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCustomIndicator(ind.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 9px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: ind.enabled ? 'rgba(6, 182, 212, 0.16)' : 'transparent',
                        color: ind.enabled ? '#06b6d4' : textMuted,
                        border: `1px solid ${ind.enabled ? '#06b6d4' : border}`
                      }}
                    >
                      {ind.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                      {ind.enabled ? 'Açık' : 'Kapalı'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomIndicator(ind.id)}
                      style={{ color: '#ef4444', padding: 5, cursor: 'pointer', background: 'transparent', border: 'none' }}
                      title="İndikatörü Sil"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 3. Paste New Pine Script Form */}
          <form onSubmit={handleCompile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: textMuted, letterSpacing: '0.05em' }}>
              YENİ PİNE SCRİPT EKLE (v4 / v5 / v6)
            </div>
            <textarea
              rows={8}
              value={pineCode}
              onChange={e => setPineCode(e.target.value)}
              placeholder={`//@version=5\nindicator("Özel SuperTrend", overlay=true)\n[st, dir] = ta.supertrend(3, 10)\nplot(st, color = dir < 0 ? color.green : color.red)`}
              style={{
                width: '100%',
                padding: 11,
                borderRadius: 8,
                border: `1px solid ${border}`,
                background: subBg,
                color: textBright,
                fontFamily: 'JetBrains Mono, Consolas, monospace',
                fontSize: 11.5,
                lineHeight: 1.5,
                resize: 'vertical'
              }}
            />

            {compileError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 7, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444', fontSize: 11.5 }}>
                <AlertTriangle size={14} />
                <span>{compileError}</span>
              </div>
            )}

            {compileSuccess && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 7, background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981', fontSize: 11.5 }}>
                <Check size={14} />
                <span>{compileSuccess}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '8px 14px',
                  borderRadius: 7,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: 'transparent',
                  color: textMuted,
                  border: `1px solid ${border}`
                }}
              >
                Kapat
              </button>
              <button
                type="submit"
                disabled={isCompiling}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 7,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: isCompiling ? 'wait' : 'pointer',
                  background: '#06b6d4',
                  color: '#020617',
                  border: 'none',
                  opacity: isCompiling ? 0.65 : 1
                }}
              >
                <Sparkles size={14} className={isCompiling ? 'spin' : ''} />
                {isCompiling ? 'AI Dönüştürüyor...' : 'Dönüştür & Grafiğe Ekle'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
