import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Home,
  Calculator,
  Users,
  Gavel,
  Truck,
  Award,
  Bell,
  BarChart3,
  Warehouse,
  Mic,
  Keyboard,
  Languages,
  UserCheck,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import VoiceAssistantDrawer from '../components/VoiceAssistantDrawer';
import AuthModal from '../components/AuthModal';

export default function MainLayout({ children }) {
  const { user, language, setLanguage, t, mode, setMode, toast, setShowAuthModal } = useApp();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [autoStartSignal, setAutoStartSignal] = useState(0);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const location = useLocation();

  const openVoiceAssistant = (autoListen = false) => {
    setVoiceOpen(true);
    if (autoListen) {
      setAutoStartSignal((s) => s + 1);
    }
  };

  const navItems = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/mandis', label: t('nav.mandis'), icon: Calculator },
    { to: '/groups', label: t('nav.groups'), icon: Users },
    { to: '/bidding', label: t('nav.bidding'), icon: Gavel },
    { to: '/orders', label: t('nav.orders'), icon: Truck },
    { to: '/storage', label: t('nav.storage'), icon: Warehouse },
    { to: '/reminders', label: t('nav.reminders'), icon: Bell },
    { to: '/impact', label: t('nav.impact'), icon: BarChart3 },
    { to: '/grading', label: t('nav.grading'), icon: Award },
  ];

  const primaryBottomItems = navItems.slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col bg-[#f7faf6]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-emerald-900 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 font-extrabold flex items-center justify-center text-lg shadow">
              ML
            </div>
            <div>
              <div className="font-extrabold text-lg leading-tight tracking-tight">{t('appName')}</div>
              <div className="text-xs text-emerald-200 hidden sm:block">{t('tagline')}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Multilingual Selector */}
            <div className="flex items-center bg-emerald-800 rounded-xl p-1 border border-emerald-700">
              <Languages className="w-4 h-4 text-emerald-200 mx-1.5 hidden sm:block" />
              {[
                { code: 'en', label: 'EN' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'mr', label: 'मराठी' },
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition ${
                    language === l.code ? 'bg-amber-400 text-emerald-950' : 'text-emerald-100 hover:bg-emerald-700'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {/* Account / Passkey Switcher */}
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-1.5 bg-emerald-800 hover:bg-emerald-700 border border-emerald-600 px-3 py-1.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-amber-300" />
              <span className="max-w-[130px] truncate">{user ? user.display_name : t('signIn')}</span>
            </button>
          </div>
        </div>

        {/* Manual Mode vs Voice Mode Primary Bar */}
        <div className="bg-emerald-950/70 border-t border-emerald-800">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setMode('manual');
                  setVoiceOpen(false);
                }}
                className={`flex-1 sm:flex-initial touch-btn text-sm py-2 px-4 rounded-xl border ${
                  mode === 'manual'
                    ? 'bg-emerald-600 text-white border-emerald-400 shadow'
                    : 'bg-emerald-900/60 text-emerald-100 border-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <Keyboard className="w-4 h-4" />
                {t('manualMode')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('voice');
                  openVoiceAssistant(true);
                }}
                className={`flex-1 sm:flex-initial touch-btn text-sm py-2 px-4 rounded-xl border ${
                  mode === 'voice'
                    ? 'bg-orange-500 text-white border-orange-300 shadow'
                    : 'bg-orange-600/90 hover:bg-orange-500 text-white border-orange-400'
                }`}
              >
                <Mic className="w-4 h-4" />
                {t('voiceMode')}
              </button>
            </div>
            <div className="hidden md:flex items-center gap-2 text-xs text-amber-200">
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 font-semibold">
                {t('demoDataBadge')}
              </span>
              <span>Maharashtra APMC & FPO Simulation</span>
            </div>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-28 right-4 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg border font-semibold text-sm ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-400'
              : 'bg-emerald-800 text-white border-emerald-500'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Body with Desktop Sidebar + Main Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex gap-6 px-3 sm:px-6 py-4">
        <aside className="hidden lg:block w-64 shrink-0">
          <nav className="card-surface p-3 sticky top-36 space-y-1" aria-label="Main Modules">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-3 rounded-xl font-semibold text-sm transition ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-gray-700 hover:bg-emerald-50 hover:text-emerald-900'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMode('voice');
                openVoiceAssistant(true);
              }}
              className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl font-semibold text-sm text-orange-800 bg-orange-50 hover:bg-orange-100 border border-orange-200 cursor-pointer"
            >
              <Mic className="w-5 h-5 shrink-0" />
              <span>{t('nav.voice')}</span>
            </button>
          </nav>
        </aside>

        <main className="flex-1 min-w-0 pb-12">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 shadow-lg"
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-5 h-16">
          {primaryBottomItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMoreMenuOpen(false)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold px-1 ${
                  active ? 'text-emerald-800 bg-emerald-50' : 'text-gray-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold px-1 cursor-pointer ${
              moreMenuOpen ? 'text-emerald-800 bg-emerald-50' : 'text-gray-600'
            }`}
          >
            {moreMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            <span>More</span>
          </button>
        </div>

        {/* Expandable More Modules Menu for Mobile */}
        {moreMenuOpen && (
          <div className="bg-white border-t border-gray-200 p-3 grid grid-cols-2 gap-2 shadow-2xl">
            {navItems.slice(4).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 p-3 rounded-xl border text-sm font-semibold ${
                      isActive ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-gray-50 text-gray-800 border-gray-200'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>

      {/* Voice Assistant & Auth Modal */}
      <VoiceAssistantDrawer
        isOpen={voiceOpen}
        onOpen={(autoListen) => openVoiceAssistant(Boolean(autoListen))}
        onClose={() => setVoiceOpen(false)}
        autoStartSignal={autoStartSignal}
      />
      <AuthModal />
    </div>
  );
}
