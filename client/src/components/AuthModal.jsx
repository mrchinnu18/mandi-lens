import React, { useState, useEffect } from 'react';
import { X, Fingerprint, UserPlus, CheckCircle2, AlertTriangle, ShieldCheck, Save } from 'lucide-react';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';

export default function AuthModal() {
  const {
    user,
    setUser,
    showAuthModal,
    setShowAuthModal,
    demoLogin,
    updateProfile,
    showToast,
    refreshMe,
    language,
    setCalculatorDraft,
  } = useApp();

  const [tab, setTab] = useState('profile'); // 'profile' | 'demo' | 'passkey' | 'register'
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [phone, setPhone] = useState('');
  const [profileForm, setProfileForm] = useState({
    display_name: '',
    phone: '',
    village: 'Niphad',
    district: 'Nashik',
    preferred_language: 'en',
    role: 'FARMER',
  });
  const [regForm, setRegForm] = useState({
    display_name: '',
    phone: '',
    village: 'Niphad',
    district: 'Nashik',
    role: 'FARMER',
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [webAuthnSupported, setWebAuthnSupported] = useState(false);

  useEffect(() => {
    setWebAuthnSupported(Boolean(window.PublicKeyCredential));
    if (showAuthModal) {
      setErrorMsg('');
      setSuccessMsg('');
      setTab(user ? 'profile' : 'demo');
      api
        .get('/auth/demo-accounts')
        .then((res) => setDemoAccounts(res.data?.data?.accounts || []))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAuthModal]);

  useEffect(() => {
    if (showAuthModal && user) {
      setProfileForm({
        display_name: user.display_name || '',
        phone: user.phone || '',
        village: user.village || 'Niphad',
        district: user.district || 'Nashik',
        preferred_language: user.preferred_language || language || 'en',
        role: user.role || 'FARMER',
      });
    }
  }, [showAuthModal, user, language]);

  useEffect(() => {
    if (!showAuthModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowAuthModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAuthModal, setShowAuthModal]);

  if (!showAuthModal) return null;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await updateProfile(profileForm);
      setSuccessMsg('Profile saved! Your updated name, village, and preferences are persisted in the database.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterPasskeyForCurrentUser = async () => {
    if (!user) return;
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const optRes = await api.post('/auth/passkey/register-options');
      const { options, challengeId } = optRes.data.data;
      const attResp = await startRegistration({ optionsJSON: options });
      const verRes = await api.post('/auth/passkey/register-verify', {
        response: attResp,
        challengeId,
      });
      if (verRes.data?.data?.verified) {
        showToast('Passkey saved on this device! You can now sign in with fingerprint, face, or device PIN.');
        setSuccessMsg('Passkey registered on this device.');
        await refreshMe();
      }
    } catch (err) {
      setErrorMsg(
        getErrorMessage(
          err,
          'Your browser or device did not complete passkey setup. You can continue using Demo Login anytime.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const optRes = await api.post('/auth/passkey/login-options', { phone: phone || undefined });
      const { options, challengeId } = optRes.data.data;
      const asseResp = await startAuthentication({ optionsJSON: options });
      const verRes = await api.post('/auth/passkey/login-verify', {
        response: asseResp,
        challengeId,
      });
      const loggedUser = verRes.data?.data?.user;
      if (verRes.data?.data?.sessionToken) {
        localStorage.setItem('mandilens_session_token', verRes.data.data.sessionToken);
      }
      setUser(loggedUser);
      setCalculatorDraft((prev) => ({ ...prev, village: loggedUser?.village || prev.village }));
      showToast(`Welcome back, ${loggedUser.display_name}`);
      setShowAuthModal(false);
    } catch (err) {
      setErrorMsg(
        getErrorMessage(
          err,
          'Passkey sign-in could not be completed on this device. Please use Demo Login or register a passkey first.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterUser = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await api.post('/auth/register', {
        ...regForm,
        preferred_language: language,
      });
      const newUser = res.data?.data?.user;
      if (res.data?.data?.sessionToken) {
        localStorage.setItem('mandilens_session_token', res.data.data.sessionToken);
      }
      setUser(newUser);
      setCalculatorDraft((prev) => ({ ...prev, village: newUser?.village || prev.village }));
      setRegForm({ display_name: '', phone: '', village: 'Niphad', district: 'Nashik', role: 'FARMER' });
      showToast(`Account created and saved for ${newUser.display_name}!`);
      setShowAuthModal(false);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowAuthModal(false);
      }}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Farmer Profile, Account and Passkey"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-emerald-200 p-5">
        <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-700" />
            <h2 className="text-xl font-bold text-gray-900">Farmer Profile & Passkey</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(false)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm text-emerald-800 font-medium">Currently signed in as:</div>
              <div className="font-bold text-emerald-950">
                {user.display_name} ({user.village}, {user.role === 'FPO_ADMIN' ? 'FPO Admin' : 'Farmer'})
              </div>
            </div>
            {webAuthnSupported && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRegisterPasskeyForCurrentUser}
                className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white text-sm px-3 py-2"
              >
                <Fingerprint className="w-4 h-4" />
                {user.hasPasskey ? 'Add Another Passkey' : 'Setup Passkey (Fingerprint/PIN)'}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {user && (
            <button
              type="button"
              onClick={() => {
                setTab('profile');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-2.5 px-2 rounded-xl font-semibold text-xs sm:text-sm border cursor-pointer ${
                tab === 'profile' ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-gray-50 text-gray-700 border-gray-200'
              }`}
            >
              My Profile
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('demo');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-xs sm:text-sm border cursor-pointer ${
              tab === 'demo' ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-gray-50 text-gray-700 border-gray-200'
            }`}
          >
            Demo Accounts
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('passkey');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-xs sm:text-sm border cursor-pointer ${
              tab === 'passkey' ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-gray-50 text-gray-700 border-gray-200'
            }`}
          >
            Passkey Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-xs sm:text-sm border cursor-pointer ${
              tab === 'register' ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-gray-50 text-gray-700 border-gray-200'
            }`}
          >
            New Farmer
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-start gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {tab === 'profile' && user && (
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={profileForm.display_name}
                onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">10-Digit Mobile Number</label>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Village</label>
                <input
                  type="text"
                  value={profileForm.village}
                  onChange={(e) => setProfileForm({ ...profileForm, village: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">District</label>
                <input
                  type="text"
                  value={profileForm.district}
                  onChange={(e) => setProfileForm({ ...profileForm, district: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Preferred Language</label>
                <select
                  value={profileForm.preferred_language}
                  onChange={(e) => setProfileForm({ ...profileForm, preferred_language: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Role</label>
                <select
                  value={profileForm.role}
                  onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
                >
                  <option value="FARMER">Farmer</option>
                  <option value="FPO_ADMIN">FPO Coordinator</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="touch-btn w-full bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              <Save className="w-5 h-5" />
              {busy ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}

        {tab === 'demo' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              <strong>Hackathon Demo Login:</strong> Switch between seeded Maharashtra farmers and FPO coordinator accounts with 1 tap.
            </div>
            {demoAccounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={busy}
                onClick={() => demoLogin(acc.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                  user?.id === acc.id
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                }`}
              >
                <div>
                  <div className="font-bold text-gray-900">{acc.display_name}</div>
                  <div className="text-sm text-gray-600">
                    {acc.village}, {acc.district} • Phone: {acc.phone} • {acc.role}
                  </div>
                </div>
                {user?.id === acc.id ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : (
                  <span className="text-sm font-semibold text-emerald-700">Use Demo</span>
                )}
              </button>
            ))}
          </div>
        )}

        {tab === 'passkey' && (
          <form onSubmit={handlePasskeyLogin} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm">
              Passwordless WebAuthn supports device fingerprint, face recognition, or device PIN where supported by your device and browser. MandiLens never stores biometric images or fingerprint data.
            </div>
            {!webAuthnSupported && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm">
                This browser does not support WebAuthn passkeys. Please use the Demo Accounts tab.
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Mobile Number (optional for discoverable passkey)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !webAuthnSupported}
              className="touch-btn w-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white"
            >
              <Fingerprint className="w-5 h-5" />
              Sign In with Device Passkey
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegisterUser} className="space-y-3">
            <p className="text-xs text-gray-600">
              No Aadhaar, bank passwords, or sensitive credentials required.
            </p>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={regForm.display_name}
                onChange={(e) => setRegForm({ ...regForm, display_name: e.target.value })}
                placeholder="e.g. Suresh Jadhav"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">10-Digit Mobile Number *</label>
              <input
                type="tel"
                required
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                placeholder="e.g. 9823012345"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Village</label>
                <input
                  type="text"
                  value={regForm.village}
                  onChange={(e) => setRegForm({ ...regForm, village: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">District</label>
                <input
                  type="text"
                  value={regForm.district}
                  onChange={(e) => setRegForm({ ...regForm, district: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Role</label>
              <select
                value={regForm.role}
                onChange={(e) => setRegForm({ ...regForm, role: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white"
              >
                <option value="FARMER">Farmer</option>
                <option value="FPO_ADMIN">FPO Coordinator</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="touch-btn w-full bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              <UserPlus className="w-5 h-5" />
              Create Farmer Account
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
