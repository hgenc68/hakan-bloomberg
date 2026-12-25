import React, { useState, useMemo } from 'react';
import { X, RotateCcw, Sliders, Palette, Code2, Sparkles, Check, AlertTriangle } from 'lucide-react';
import { DEFAULT_HKN_OPTIONS, runCustomPineIndicator } from '../utils/pineEngine';

export default function IndicatorSettingsPopup({
  isLight = false,
  target, // { type: 'hkn' } | { type: 'custom', indicator }
  candles = [],
  hknOptions,
  onUpdateHknOptions,
  onUpdateCustomIndicator,
  onClose
}) {
  const [activeTab, setActiveTab] = useState('inputs'); // 'inputs' | 'style' | 'code'
  const [editCode, setEditCode] = useState(target?.indicator?.pineSource || '');
  const [isRecompiling, setIsRecompiling] = useState(false);
  const [recompileErr, setRecompileErr] = useState('');
  const [recompileOk, setRecompileOk] = useState('');

  const customInd = target?.type === 'custom' ? target.indicator : null;

  const previewRun = useMemo(() => {
    if (!customInd?.jsBody) return { plots: [], markers: [], boxes: [], error: null };
    return runCustomPineIndicator(
      customInd.jsBody,
      candles,
      customInd.inputValues || {},
      customInd.styleOverrides || {}
    );
  }, [customInd, candles]);

  if (!target) return null;

  const bg = isLight ? '#ffffff' : '#0f1629';
  const subBg = isLight ? '#f8fafc' : '#080d1a';
  const border = isLight ? '#cbd5e1' : 'rgba(255,255,255,0.12)';
  const textBright = isLight ? '#0f172a' : '#f1f5f9';
  const textMuted = isLight ? '#475569' : '#94a3b8';
  const inputStyle = {
    background: isLight ? '#ffffff' : '#050814',
    color: textBright,
    border: `1px solid ${border}`,
    borderRadius: 6,
    padding: '4px 8px',
    fontSize: 12,
    outline: 'none'
  };

  const title = target.type === 'hkn'
    ? 'Hkn Trading Toolkit — Ayarlar'
    : `${customInd?.name || 'Özel Pine İndikatör'} — Ayarlar`;

  const handleRecompile = async () => {
    const trimmed = editCode.trim();
    if (trimmed.length < 15) {
      setRecompileErr('Geçerli bir Pine Script kodu girin.');
      return;
    }
    setIsRecompiling(true);
    setRecompileErr('');
    setRecompileOk('');
    try {
      const res = await fetch('/api/compile-pine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pineCode: trimmed })
      });
      const json = await res.json().catch(() => ({}));
      if (json?.status !== 'success' || !json.indicator?.jsBody) {
        throw new Error(json?.message || 'Derlenemedi.');
      }
      const dry = runCustomPineIndicator(json.indicator.jsBody, candles, json.indicator.inputValues || {});
      if (dry.error) throw new Error(`Doğrulama hatası: ${dry.error}`);
      await onUpdateCustomIndicator(customInd.id, {
        name: json.indicator.name || customInd.name,
        overlay: json.indicator.overlay !== false,
        summary: json.indicator.summary || customInd.summary,
        inputs: json.indicator.inputs || [],
        inputValues: json.indicator.inputValues || {},
        jsBody: json.indicator.jsBody,
        pineSource: trimmed.slice(0, 12000),
        plotCount: dry.plots.length
      });
      setRecompileOk('Pine Script yeniden derlendi ve grafiğe uygulandı!');
    } catch (err) {
      setRecompileErr(err?.message || 'Hata oluştu.');
    } finally {
      setIsRecompiling(false);
    }
  };

  const hkn = { ...DEFAULT_HKN_OPTIONS, ...(hknOptions || {}) };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10020,
        background: 'rgba(2, 6, 23, 0.65)',
        backdropFilter: 'blur(3px)',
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
          maxWidth: 500,
          maxHeight: '86vh',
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
            padding: '12px 16px',
            borderBottom: `1px solid ${border}`
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sliders size={15} color="#38bdf8" />
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: textMuted, cursor: 'pointer', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* TradingView-style Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 4,
            padding: '8px 16px 0',
            borderBottom: `1px solid ${border}`,
            background: subBg
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('inputs')}
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'inputs' ? '2px solid #38bdf8' : '2px solid transparent',
              color: activeTab === 'inputs' ? '#38bdf8' : textMuted,
              fontSize: 12,
              fontWeight: 700,
              padding: '6px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <Sliders size={12} /> Girdiler
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('style')}
            style={{
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'style' ? '2px solid #38bdf8' : '2px solid transparent',
              color: activeTab === 'style' ? '#38bdf8' : textMuted,
              fontSize: 12,
              fontWeight: 700,
              padding: '6px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <Palette size={12} /> Stil
          </button>
          {target.type === 'custom' && (
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: activeTab === 'code' ? '2px solid #c084fc' : '2px solid transparent',
                color: activeTab === 'code' ? '#c084fc' : textMuted,
                fontSize: 12,
                fontWeight: 700,
                padding: '6px 12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <Code2 size={12} /> Pine Kodu
            </button>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {target.type === 'hkn' && activeTab === 'inputs' && (
            <>
              {/* Group 1: Support & Resistance */}
              <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#10b981', letterSpacing: 0.6, marginBottom: 10 }}>
                  SUPPORT & RESISTANCE
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hkn.showSr !== false}
                      onChange={e => onUpdateHknOptions({ showSr: e.target.checked })}
                    />
                    <span>Support / Resistance Bölgelerini Göster</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, color: textMuted }}>Periyot:</span>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      value={hkn.srLen}
                      onChange={e => onUpdateHknOptions({ srLen: Math.max(5, Math.min(80, Number(e.target.value) || 30)) })}
                      style={{ ...inputStyle, width: 64 }}
                    />
                  </div>

                  <span style={{ fontSize: 12, color: textMuted }}>ATR Kutu Genişlik Çarpanı</span>
                  <input
                    type="number"
                    min={0.05}
                    max={2}
                    step={0.05}
                    value={hkn.atrMult}
                    onChange={e => onUpdateHknOptions({ atrMult: Math.max(0.05, Math.min(2, Number(e.target.value) || 0.3)) })}
                    style={{ ...inputStyle, width: 64 }}
                  />
                </div>
              </div>

              {/* Group 2: RSI & Divergence */}
              <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#38bdf8', letterSpacing: 0.6, marginBottom: 10 }}>
                  RSI & DIVERGENCE (ALT PANEL)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hkn.showRsiPane !== false}
                      onChange={e => onUpdateHknOptions({ showRsiPane: e.target.checked })}
                    />
                    <span>Hkn RSI Alt Panelini Göster</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, color: textMuted }}>RSI:</span>
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={hkn.rsiLen}
                      onChange={e => onUpdateHknOptions({ rsiLen: Math.max(2, Math.min(100, Number(e.target.value) || 24)) })}
                      style={{ ...inputStyle, width: 64 }}
                    />
                  </div>

                  <span style={{ fontSize: 12, color: textMuted }}>OS / OB Seviyeleri</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="number"
                      min={5}
                      max={49}
                      value={hkn.oversold}
                      onChange={e => onUpdateHknOptions({ oversold: Math.max(5, Math.min(49, Number(e.target.value) || 30)) })}
                      style={{ ...inputStyle, width: 56 }}
                      title="Oversold (Aşırı Satım)"
                    />
                    <span style={{ color: textMuted }}>/</span>
                    <input
                      type="number"
                      min={51}
                      max={95}
                      value={hkn.overbought}
                      onChange={e => onUpdateHknOptions({ overbought: Math.max(51, Math.min(95, Number(e.target.value) || 70)) })}
                      style={{ ...inputStyle, width: 56 }}
                      title="Overbought (Aşırı Alım)"
                    />
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(hkn.showDiv)}
                      onChange={e => onUpdateHknOptions({ showDiv: e.target.checked })}
                    />
                    <span>Uyumsuzluk (Divergence) Çizgileri</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, color: textMuted }}>Lookback:</span>
                    <input
                      type="number"
                      min={2}
                      max={40}
                      value={hkn.divLen}
                      onChange={e => onUpdateHknOptions({ divLen: Math.max(2, Math.min(40, Number(e.target.value) || 10)) })}
                      style={{ ...inputStyle, width: 64 }}
                    />
                  </div>
                </div>
              </div>

              {/* Group 3: Correction % */}
              <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#60a5fa', letterSpacing: 0.6, marginBottom: 10 }}>
                  CORRECTION (DÜZELTME % KUTULARI)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(hkn.showCor)}
                      onChange={e => onUpdateHknOptions({ showCor: e.target.checked })}
                    />
                    <span>Correction % Kutularını Göster</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, color: textMuted }}>Eşik %:</span>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={hkn.correctionPct}
                      onChange={e => onUpdateHknOptions({ correctionPct: Math.max(1, Math.min(40, Number(e.target.value) || 5)) })}
                      style={{ ...inputStyle, width: 64 }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {target.type === 'hkn' && activeTab === 'style' && (
            <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12, display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, alignItems: 'center' }}>
              <span style={{ fontSize: 12 }}>Destek Bölgesi Rengi (Bullish S/R)</span>
              <input type="color" value={hkn.bulCol} onChange={e => onUpdateHknOptions({ bulCol: e.target.value })} style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }} />

              <span style={{ fontSize: 12 }}>Direnç Bölgesi Rengi (Bearish S/R)</span>
              <input type="color" value={hkn.berCol} onChange={e => onUpdateHknOptions({ berCol: e.target.value })} style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }} />

              <span style={{ fontSize: 12 }}>Bölge Opaklığı ({Math.round((hkn.srOpacity || 0.3) * 100)}%)</span>
              <input
                type="range"
                min={0.1}
                max={0.75}
                step={0.05}
                value={hkn.srOpacity}
                onChange={e => onUpdateHknOptions({ srOpacity: Number(e.target.value) })}
                style={{ width: 110 }}
              />

              <span style={{ fontSize: 12 }}>Pozitif Uyumsuzluk (Bullish Div) Rengi</span>
              <input type="color" value={hkn.bullDivCol} onChange={e => onUpdateHknOptions({ bullDivCol: e.target.value })} style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }} />

              <span style={{ fontSize: 12 }}>Negatif Uyumsuzluk (Bearish Div) Rengi</span>
              <input type="color" value={hkn.bearDivCol} onChange={e => onUpdateHknOptions({ bearDivCol: e.target.value })} style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }} />

              <span style={{ fontSize: 12 }}>Correction % Kutu Rengi</span>
              <input type="color" value={hkn.corrCol} onChange={e => onUpdateHknOptions({ corrCol: e.target.value })} style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }} />
            </div>
          )}

          {/* CUSTOM PINE SCRIPT INDICATOR: INPUTS TAB */}
          {target.type === 'custom' && activeTab === 'inputs' && customInd && (
            <>
              <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: textMuted }}>İndikatör Adı</span>
                  <input
                    type="text"
                    value={customInd.name || ''}
                    onChange={e => onUpdateCustomIndicator(customInd.id, { name: e.target.value })}
                    style={{ ...inputStyle, width: 200 }}
                  />
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={customInd.overlay !== false}
                      onChange={e => onUpdateCustomIndicator(customInd.id, { overlay: e.target.checked })}
                    />
                    <span>Fiyat Grafiği Üzerinde Çiz (Overlay)</span>
                  </label>
                  <span style={{ fontSize: 10.5, color: textMuted }}>
                    {customInd.overlay !== false ? 'Ana Grafik' : 'Bağımsız Ölçek'}
                  </span>
                </div>
              </div>

              <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#c084fc', letterSpacing: 0.6, marginBottom: 10 }}>
                  PINE SCRIPT PARAMETRELERİ (INPUTS)
                </div>
                {Array.isArray(customInd.inputs) && customInd.inputs.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                    {customInd.inputs.map(inp => {
                      const val = customInd.inputValues?.[inp.key] ?? inp.default;
                      const setVal = (newVal) => {
                        onUpdateCustomIndicator(customInd.id, {
                          inputValues: { ...(customInd.inputValues || {}), [inp.key]: newVal }
                        });
                      };
                      return (
                        <React.Fragment key={inp.key}>
                          <span style={{ fontSize: 12 }}>{inp.label || inp.key}</span>
                          {inp.type === 'bool' ? (
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={e => setVal(e.target.checked)}
                            />
                          ) : inp.type === 'color' ? (
                            <input
                              type="color"
                              value={typeof val === 'string' && val.startsWith('#') ? val.slice(0, 7) : '#38bdf8'}
                              onChange={e => setVal(e.target.value)}
                              style={{ width: 38, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }}
                            />
                          ) : (
                            <input
                              type="number"
                              min={inp.min}
                              max={inp.max}
                              step={inp.step || (inp.type === 'int' ? 1 : 0.1)}
                              value={val ?? ''}
                              onChange={e => setVal(inp.type === 'int' ? parseInt(e.target.value, 10) || 0 : parseFloat(e.target.value) || 0)}
                              style={{ ...inputStyle, width: 84 }}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: textMuted, lineHeight: 1.5 }}>
                    Bu indikatörde kayıtlı dinamik parametre yok. <strong>Pine Kodu</strong> sekmesinden kodu düzenleyip yeniden derleyebilir veya <strong>Stil</strong> sekmesinden çizgi renk ve kalınlığını değiştirebilirsin.
                  </div>
                )}
              </div>
            </>
          )}

          {/* CUSTOM PINE SCRIPT INDICATOR: STYLE TAB */}
          {target.type === 'custom' && activeTab === 'style' && customInd && (
            <div style={{ background: subBg, border: `1px solid ${border}`, borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#38bdf8', letterSpacing: 0.6 }}>
                ÇİZGİ RENK & KALINLIK STİLLERİ
              </div>
              {previewRun.plots.length === 0 ? (
                <div style={{ fontSize: 11.5, color: textMuted }}>Aktif çizgi (plot) bulunamadı.</div>
              ) : (
                previewRun.plots.map((plot, idx) => {
                  const curOv = customInd.styleOverrides?.[idx] || {};
                  const updatePlotStyle = (patch) => {
                    onUpdateCustomIndicator(customInd.id, {
                      styleOverrides: {
                        ...(customInd.styleOverrides || {}),
                        [idx]: { ...curOv, ...patch }
                      }
                    });
                  };
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 6,
                        background: bg,
                        border: `1px solid ${border}`
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={plot.visible !== false}
                          onChange={e => updatePlotStyle({ visible: e.target.checked })}
                        />
                        <span>{plot.name}</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="color"
                          value={plot.color.startsWith('#') ? plot.color.slice(0, 7) : '#38bdf8'}
                          onChange={e => updatePlotStyle({ color: e.target.value })}
                          style={{ width: 32, height: 24, border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <select
                          value={plot.lineWidth}
                          onChange={e => updatePlotStyle({ lineWidth: Number(e.target.value) })}
                          style={{ ...inputStyle, padding: '2px 6px', fontSize: 11 }}
                        >
                          <option value={1}>1 px</option>
                          <option value={2}>2 px</option>
                          <option value={3}>3 px</option>
                          <option value={4}>4 px</option>
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* CUSTOM PINE SCRIPT INDICATOR: PINE SOURCE CODE TAB */}
          {target.type === 'custom' && activeTab === 'code' && customInd && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <textarea
                value={editCode}
                onChange={e => setEditCode(e.target.value)}
                rows={11}
                style={{
                  width: '100%',
                  background: isLight ? '#f8fafc' : '#050814',
                  color: textBright,
                  border: `1px solid ${border}`,
                  borderRadius: 8,
                  padding: 10,
                  fontSize: 11,
                  fontFamily: 'Consolas, Monaco, monospace',
                  resize: 'vertical'
                }}
              />
              {recompileErr && (
                <div style={{ fontSize: 11, color: '#f87171', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <AlertTriangle size={13} /> {recompileErr}
                </div>
              )}
              {recompileOk && (
                <div style={{ fontSize: 11, color: '#10b981', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Check size={13} /> {recompileOk}
                </div>
              )}
              <button
                type="button"
                disabled={isRecompiling}
                onClick={handleRecompile}
                style={{
                  alignSelf: 'flex-end',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: 'linear-gradient(135deg, #0284c7, #6366f1)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 7,
                  padding: '6px 14px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: isRecompiling ? 'wait' : 'pointer'
                }}
              >
                <Sparkles size={13} />
                {isRecompiling ? 'Derleniyor...' : 'Yeniden Derle & Güncelle'}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 16px',
            borderTop: `1px solid ${border}`,
            background: subBg
          }}
        >
          {target.type === 'hkn' ? (
            <button
              type="button"
              onClick={() => onUpdateHknOptions(DEFAULT_HKN_OPTIONS)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: 'transparent',
                border: `1px solid ${border}`,
                borderRadius: 6,
                padding: '5px 10px',
                fontSize: 11,
                color: textMuted,
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={12} /> Varsayılana Sıfırla
            </button>
          ) : (
            <span style={{ fontSize: 10.5, color: textMuted }}>Değişiklikler anında kaydedilir</span>
          )}
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: 6,
              padding: '6px 18px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}
