import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import Navigation from './components/Navigation';
import Sidebar from './components/Sidebar';
import ErrorBoundary from './components/ErrorBoundary';
import MobileCompanionView from './components/MobileCompanionView';

import { Chart as ChartJS, registerables } from 'chart.js';
ChartJS.register(...registerables);

// Static imports for core interconnected tabs (SingleStock, Top10, ModelPortfolio, RiskRadar, ProChart)
import SingleStockTab from './pages/SingleStockTab';
import Top10QuantTab from './pages/Top10QuantTab';
import ModelPortfolioTab from './pages/ModelPortfolioTab';
import RiskRadarTab from './pages/RiskRadarTab';
import ProChartTab from './pages/ProChartTab';

// Safe lazy loader that auto-reloads on deployment chunk hash mismatches
function safeLazy(importFn) {
  return lazy(() =>
    importFn().catch((err) => {
      console.warn('Dynamic chunk load failed, retrying page reload...', err);
      if (typeof window !== 'undefined') {
        const lastReload = Number(sessionStorage.getItem('last_chunk_reload') || 0);
        if (Date.now() - lastReload > 10000) {
          sessionStorage.setItem('last_chunk_reload', String(Date.now()));
          window.location.reload();
        }
      }
      throw err;
    })
  );
}

// Code-split other tabs via safeLazy
const MarketPulseTab = safeLazy(() => import('./pages/MarketPulseTab'));
const OverviewTab = safeLazy(() => import('./pages/OverviewTab'));
const HoldingsTab = safeLazy(() => import('./pages/HoldingsTab'));
const BenchmarkTab = safeLazy(() => import('./pages/BenchmarkTab'));
const ShieldTab = safeLazy(() => import('./pages/ShieldTab'));
const TradeLedgerTab = safeLazy(() => import('./pages/TradeLedgerTab'));
const ManageTab = safeLazy(() => import('./pages/ManageTab'));
const PotentialStocksTab = safeLazy(() => import('./pages/PotentialStocksTab'));
const DailyBulletinTab = safeLazy(() => import('./pages/DailyBulletinTab'));
const FundXRayTab = safeLazy(() => import('./pages/FundXRayTab'));
const CapitalFlowTab = safeLazy(() => import('./pages/CapitalFlowTab'));

import {
  AddHoldingModal,
  SellHoldingModal,
  EditHoldingModal,
  TransferToShieldModal,
  AddGoldModal,
  UpdatePpfModal,
  UpdateCashModal
} from './components/Modals';
import AlertsCenterModal from './components/AlertsCenterModal';
import PositionSizerModal from './components/PositionSizerModal';
import ThesisJournalModal from './components/ThesisJournalModal';

function MainTerminal() {
  const { activeTab, setActiveTab, setLastNavigatedFrom, loading, toast } = useApp();

  // Automatic Mobile & Tablet Companion detection (<= 900px or ?mobile=1)
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 900 || window.location.search.includes('mobile=1');
  });
  const [forceDesktop, setForceDesktop] = useState(() => {
    try {
      return sessionStorage.getItem('bloomberg_force_desktop') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onResize = () => {
      const mobileParam = window.location.search.includes('mobile=1');
      setIsMobileViewport(window.innerWidth <= 900 || mobileParam);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleSwitchToDesktop = () => {
    setForceDesktop(true);
    try { sessionStorage.setItem('bloomberg_force_desktop', '1'); } catch {}
  };

  const handleSwitchToMobile = () => {
    setForceDesktop(false);
    try { sessionStorage.removeItem('bloomberg_force_desktop'); } catch {}
  };

  // Sidebar collapse state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('bloomberg_sidebar_collapsed') === 'true';
    } catch (e) {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('bloomberg_sidebar_collapsed', String(next));
      } catch (e) {}
      return next;
    });
  };

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedSellHolding, setSelectedSellHolding] = useState(null);
  const [selectedEditHolding, setSelectedEditHolding] = useState(null);
  const [transferModalAmount, setTransferModalAmount] = useState(null);
  const [showAddGoldModal, setShowAddGoldModal] = useState(false);
  const [showPpfModal, setShowPpfModal] = useState(false);
  const [showCashModal, setShowCashModal] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showSizerModal, setShowSizerModal] = useState(false);
  const [selectedThesisHolding, setSelectedThesisHolding] = useState(null);

  // Selected stock for SingleStockTab
  const [selectedStockTicker, setSelectedStockTicker] = useState('NVDA');

  if (loading) {
    return (
      <div className="terminal-loading">
        <div className="loading-spinner"></div>
        <div className="loading-text mono">BLOOMBERG TERMINAL CLOUD BAĞLANIYOR...</div>
      </div>
    );
  }

  if (isMobileViewport && !forceDesktop) {
    return (
      <>
        {toast && (
          <div className="terminal-toast">
            <span className="toast-icon">{toast.icon}</span>
            <span className="toast-msg">{toast.message}</span>
          </div>
        )}
        <MobileCompanionView onSwitchToDesktop={handleSwitchToDesktop} />
      </>
    );
  }

  return (
    <div className="terminal-container">
      {isMobileViewport && forceDesktop && (
        <button
          type="button"
          className="mobile-return-fab"
          onClick={handleSwitchToMobile}
        >
          📱 Cep CIO Moduna Dön
        </button>
      )}
      {/* Toast Notification */}
      {toast && (
        <div className="terminal-toast">
          <span className="toast-icon">{toast.icon}</span>
          <span className="toast-msg">{toast.message}</span>
        </div>
      )}

      {/* Header with Ticker Tape */}
      <Header
        onOpenAlertsModal={(ticker) => setShowAlertsModal(ticker || true)}
        onOpenSizerModal={(ticker) => setShowSizerModal(ticker || true)}
      />

      {/* Top Command Hub: Piyasa & Araştırma Radarı */}
      <Navigation />

      {/* Main Terminal Layout: Sol Portföy Sütunu + Dinamik Çalışma Alanı */}
      <div className="terminal-body-layout">
        <Sidebar 
          collapsed={sidebarCollapsed} 
          onToggle={handleToggleSidebar} 
        />

        <main className="terminal-main">
          <ErrorBoundary key={activeTab}>
            <Suspense fallback={
              <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--cyan)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                <div className="loading-spinner" style={{ margin: '0 auto 12px auto' }}></div>
                <span>MODÜL YÜKLENİYOR...</span>
              </div>
            }>
            {activeTab === 'pro_chart' && (
              <ProChartTab
                onOpenAddModal={(ticker) => setShowAddModal(ticker || true)}
                onOpenSellModal={(h) => setSelectedSellHolding(h)}
                selectedTicker={selectedStockTicker}
                onSelectTicker={(t) => setSelectedStockTicker(t)}
              />
            )}

            {(activeTab === 'daily_bulletin' || activeTab === 'broadcast_studio') && (
              <DailyBulletinTab
                onSelectStock={(ticker) => {
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'daily_bulletin',
                      label: 'Günlük Bülten'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('single_stock');
                }}
                onOpenAlertsModal={(ticker) => setShowAlertsModal(ticker || true)}
              />
            )}

            {activeTab === 'fund_xray' && (
              <FundXRayTab 
                onSelectStock={(t) => {
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'fund_xray',
                      label: 'Fon & ETF Röntgeni'
                    });
                  }
                  setSelectedStockTicker(t);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'market' && (
              <MarketPulseTab 
                onSelectStock={(ticker) => {
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'market',
                      label: 'Piyasa Nabzı'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'capital_flow' && (
              <CapitalFlowTab 
                onSelectStock={(ticker) => {
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'capital_flow',
                      label: 'Sermaye Akışı'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'potential' && (
              <PotentialStocksTab
                onOpenAddModal={(ticker) => setShowAddModal(ticker || true)}
                onSelectStockForAnalysis={(ticker) => {
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'potential',
                      label: 'Potansiyel Hisseler'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'overview' && <OverviewTab />}
            
            {activeTab === 'holdings' && (
              <HoldingsTab
                onOpenAddModal={(ticker) => setShowAddModal(ticker || true)}
                onOpenSellModal={(h) => setSelectedSellHolding(h)}
                onOpenEditModal={(h) => setSelectedEditHolding(h)}
                onOpenThesisModal={(h) => setSelectedThesisHolding(h)}
                onOpenAlertsModal={(ticker) => setShowAlertsModal(ticker || true)}
                onOpenSizerModal={(ticker) => setShowSizerModal(ticker || true)}
                onOpenCashModal={() => setShowCashModal(true)}
                onOpenPpfModal={() => setShowPpfModal(true)}
                onSelectStockForChart={(t) => {
                  const ticker = typeof t === 'object' && t !== null ? (t.clean_ticker || t.ticker || '') : (t || '');
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'holdings',
                      label: 'Pozisyonlar & Varlıklar'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('pro_chart');
                }}
                onSelectStockForAnalysis={(t) => {
                  const ticker = typeof t === 'object' && t !== null ? (t.clean_ticker || t.ticker || '') : (t || '');
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'holdings',
                      label: 'Pozisyonlar & Varlıklar'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'benchmark' && <BenchmarkTab />}

            {activeTab === 'health' && (
              <RiskRadarTab
                onOpenSellModal={(h) => setSelectedSellHolding(h)}
                onOpenAddModal={(ticker) => setShowAddModal(ticker || true)}
              />
            )}

            {activeTab === 'shield' && (
              <ShieldTab
                onOpenAddGoldModal={() => setShowAddGoldModal(true)}
                onOpenPpfModal={() => setShowPpfModal(true)}
                onOpenCashModal={() => setShowCashModal(true)}
              />
            )}

            {activeTab === 'single_stock' && (
              <SingleStockTab
                selectedTicker={selectedStockTicker}
                onSelectTicker={(t) => setSelectedStockTicker(t)}
              />
            )}

            {activeTab === 'top10' && (
              <Top10QuantTab
                onSelectStock={(t) => {
                  setSelectedStockTicker(t);
                  setActiveTab('single_stock');
                }}
                onSelectStockForChart={(t) => {
                  const ticker = typeof t === 'object' && t !== null ? (t.clean_ticker || t.ticker || '') : (t || '');
                  if (setLastNavigatedFrom) {
                    setLastNavigatedFrom({
                      tab: 'top10',
                      label: 'En Güçlü 10'
                    });
                  }
                  setSelectedStockTicker(ticker);
                  setActiveTab('pro_chart');
                }}
              />
            )}

            {activeTab === 'model' && (
              <ModelPortfolioTab 
                onSelectStock={(t) => {
                  setSelectedStockTicker(t);
                  setActiveTab('single_stock');
                }}
              />
            )}

            {activeTab === 'ledger' && (
              <TradeLedgerTab
                onOpenTransferModal={(amt) => setTransferModalAmount(typeof amt === 'number' ? Math.max(0, amt) : 0)}
              />
            )}

            {activeTab === 'manage' && (
              <ManageTab
                onOpenAddModal={() => setShowAddModal(true)}
                onOpenSellModal={(h) => setSelectedSellHolding(h)}
                onOpenEditModal={(h) => setSelectedEditHolding(h)}
                onOpenAddGoldModal={() => setShowAddGoldModal(true)}
                onOpenPpfModal={() => setShowPpfModal(true)}
                onOpenCashModal={() => setShowCashModal(true)}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      </div>

      {/* Modals */}
      {showAddModal && (
        <AddHoldingModal
          initialTicker={typeof showAddModal === 'string' ? showAddModal : ''}
          onClose={() => setShowAddModal(false)}
        />
      )}
      
      {selectedSellHolding && (
        <SellHoldingModal
          holding={selectedSellHolding}
          onClose={() => setSelectedSellHolding(null)}
        />
      )}

      {selectedEditHolding && (
        <EditHoldingModal
          holding={selectedEditHolding}
          onClose={() => setSelectedEditHolding(null)}
        />
      )}

      {transferModalAmount !== null && (
        <TransferToShieldModal
          defaultAmount={transferModalAmount}
          onClose={() => setTransferModalAmount(null)}
        />
      )}

      {showAddGoldModal && <AddGoldModal onClose={() => setShowAddGoldModal(false)} />}
      {showPpfModal && <UpdatePpfModal onClose={() => setShowPpfModal(false)} />}
      {showCashModal && <UpdateCashModal onClose={() => setShowCashModal(false)} />}

      {showAlertsModal && (
        <AlertsCenterModal
          initialTicker={typeof showAlertsModal === 'string' ? showAlertsModal : ''}
          onClose={() => setShowAlertsModal(false)}
        />
      )}

      {showSizerModal && (
        <PositionSizerModal
          initialTicker={typeof showSizerModal === 'string' ? showSizerModal : ''}
          onOpenAddWithTicker={(t) => setShowAddModal(t || true)}
          onClose={() => setShowSizerModal(false)}
        />
      )}

      {selectedThesisHolding && (
        <ThesisJournalModal
          holding={selectedThesisHolding}
          onClose={() => setSelectedThesisHolding(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainTerminal />
    </AppProvider>
  );
}
