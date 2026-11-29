import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { getErrorMessage } from '../services/api';
import en from '../translations/en.json';
import hi from '../translations/hi.json';
import mr from '../translations/mr.json';

const TRANSLATIONS = { en, hi, mr };

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [language, setLanguageState] = useState(() => localStorage.getItem('mandilens_lang') || 'en');
  const [mode, setMode] = useState('manual'); // 'manual' | 'voice'
  const [toast, setToast] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Shared calculator state so Voice Assistant can populate & trigger it seamlessly
  const [calculatorDraft, setCalculatorDraft] = useState({
    village: 'Niphad',
    crop: 'Onion',
    grade: 'Grade A',
    quantity: '',
    transportType: 'Shared FPO Truck',
    autoRunSignal: 0,
  });

  const [lastCalculationSummary, setLastCalculationSummary] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev));
    }, 4000);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data?.data?.user) {
        setUser(res.data.data.user);
        setCalculatorDraft((prev) => ({
          ...prev,
          village: res.data.data.user.village || prev.village,
        }));
      } else {
        // Auto-sign into default demo farmer so app is immediately usable for farmers & judges
        const demoRes = await api.post('/auth/demo-login', {});
        const demoUser = demoRes.data?.data?.user;
        if (demoRes.data?.data?.sessionToken) {
          localStorage.setItem('mandilens_session_token', demoRes.data.data.sessionToken);
        }
        setUser(demoUser);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const setLanguage = useCallback(
    async (lang) => {
      if (!TRANSLATIONS[lang]) return;
      setLanguageState(lang);
      localStorage.setItem('mandilens_lang', lang);
      if (user) {
        try {
          await api.put('/auth/language', { language: lang });
        } catch {
          // ignore non-critical persistence failure
        }
      }
    },
    [user]
  );

  const t = useCallback(
    (keyPath) => {
      const keys = keyPath.split('.');
      let cur = TRANSLATIONS[language] || TRANSLATIONS.en;
      for (const k of keys) {
        if (cur && Object.prototype.hasOwnProperty.call(cur, k)) {
          cur = cur[k];
        } else {
          cur = undefined;
          break;
        }
      }
      if (cur !== undefined) return cur;
      // fallback to English
      let fb = TRANSLATIONS.en;
      for (const k of keys) {
        fb = fb?.[k];
      }
      return fb || keyPath;
    },
    [language]
  );

  const speak = useCallback(
    (text) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return false;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const langMap = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };
        utter.lang = langMap[language] || 'en-IN';
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang === utter.lang) ||
          voices.find((v) => v.lang.startsWith(language)) ||
          voices.find((v) => v.lang.includes('IN'));
        if (preferred) utter.voice = preferred;
        utter.rate = 0.95;
        window.speechSynthesis.speak(utter);
        return true;
      } catch {
        return false;
      }
    },
    [language]
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const demoLogin = useCallback(
    async (userId) => {
      try {
        const res = await api.post('/auth/demo-login', { userId });
        const u = res.data?.data?.user;
        if (res.data?.data?.sessionToken) {
          localStorage.setItem('mandilens_session_token', res.data.data.sessionToken);
        }
        setUser(u);
        setCalculatorDraft((prev) => ({ ...prev, village: u?.village || prev.village }));
        showToast(res.data?.message || `Signed in as ${u?.display_name}`);
        setShowAuthModal(false);
        return u;
      } catch (err) {
        showToast(getErrorMessage(err), 'error');
        throw err;
      }
    },
    [showToast]
  );

  const updateProfile = useCallback(
    async (profileData) => {
      const res = await api.put('/auth/profile', profileData);
      const updatedUser = res.data?.data?.user;
      if (updatedUser) {
        setUser(updatedUser);
        setCalculatorDraft((prev) => ({ ...prev, village: updatedUser.village || prev.village }));
        if (updatedUser.preferred_language && TRANSLATIONS[updatedUser.preferred_language]) {
          setLanguageState(updatedUser.preferred_language);
          localStorage.setItem('mandilens_lang', updatedUser.preferred_language);
        }
      }
      showToast(res.data?.message || 'Profile saved successfully');
      return updatedUser;
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('mandilens_session_token');
    setUser(null);
    showToast('Signed out');
    setShowAuthModal(true);
  }, [showToast]);

  const localizeCrop = useCallback(
    (cropName) => {
      return t(`crops.${cropName}`) || cropName;
    },
    [t]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        authLoading,
        refreshMe,
        demoLogin,
        updateProfile,
        logout,
        language,
        setLanguage,
        t,
        localizeCrop,
        mode,
        setMode,
        speak,
        stopSpeaking,
        toast,
        showToast,
        showAuthModal,
        setShowAuthModal,
        calculatorDraft,
        setCalculatorDraft,
        lastCalculationSummary,
        setLastCalculationSummary,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
