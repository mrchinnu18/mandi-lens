import React, { useState, useEffect } from 'react';
import { X, Fingerprint, UserPlus, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import api, { getErrorMessage } from '../services/api';
import { useApp } from '../context/AppContext';

export default function AuthModal() {
  const { user, setUser, showAuthModal, setShowAuthModal, demoLogin, showToast, refreshMe } = useApp();
  const [tab, setTab] = useState('demo'); // 'demo' | 'passkey' | 'register'
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [phone, setPhone] = useState('');
  const [regForm, setRegForm] = useState({
    display_name: '',
    phone: '',
    village: 'Niphad',
    district: 'Nashik',
    role: 'FARMER',
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [webAuthnSupported, setWebAuthnSupported] = useState(false);

  useEffect(() => {
    setWebAuthnSupported(Boolean(window.PublicKeyCredential));
    if (showAuthModal) {
      api
        .get('/auth/demo-accounts')
        .then((res) => setDemoAccounts(res.data?.data?.accounts || []))
        .catch(() => {});
    }
  }, [showAuthModal]);

  if (!showAuthModal) return null;

  const handleRegisterPasskeyForCurrentUser = async () => {
    if (!user) return;
    setBusy(true);
    setErrorMsg('');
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
    try {
      const res = await api.post('/auth/register', regForm);
      const newUser = res.data?.data?.user;
      if (res.data?.data?.sessionToken) {
        localStorage.setItem('mandilens_session_token', res.data.data.sessionToken);
      }
      setUser(newUser);
      showToast(`Account created for ${newUser.display_name}!`);
      setShowAuthModal(false);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Farmer Sign In and Passkey Authentication"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-emerald-200 p-5">
        <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-700" />
            <h2 className="text-xl font-bold text-gray-900">Farmer Account & Passkey</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(false)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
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

        <div className="grid grid-cols-3 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              setTab('demo');
              setErrorMsg('');
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-sm border ${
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
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-sm border ${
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
            }}
            className={`py-2.5 px-2 rounded-xl font-semibold text-sm border ${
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
                className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between ${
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
