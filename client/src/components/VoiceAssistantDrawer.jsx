import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, X, Volume2, Sparkles, Info, CheckCircle2, Send, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { parseVoiceCommand } from '../utils/voiceParser';
import api from '../services/api';
import { formatINR } from '../utils/format';

const SAMPLE_CHIPS = {
  en: [
    'Calculate onion profit',
    'I have 20 quintals of onion Grade A shared FPO truck',
    'Show best mandi',
    'Read highest bid',
    'Show my orders',
    'Read my reminders',
    'Explain Grade A',
  ],
  hi: [
    'प्याज का मुनाफा निकालें',
    'मेरे पास 20 क्विंटल प्याज ग्रेड A साझा FPO ट्रक है',
    'सबसे अच्छी मंडी दिखाओ',
    'सबसे ऊंची बोली बताओ',
    'मेरे ऑर्डर दिखाओ',
    'मेरे रिमाइंडर पढ़ो',
  ],
  mr: [
    'कांद्याचा नफा मोजा',
    'माझ्याकडे २० क्विंटल कांदा ग्रेड A सामायिक FPO ट्रक आहे',
    'सर्वोत्तम मंडी दाखवा',
    'सर्वाधिक बोली वाचा',
    'माझे व्यवहार दाखवा',
    'माझी आठवण वाचा',
  ],
};

export default function VoiceAssistantDrawer({ isOpen, onOpen, onClose, autoStartSignal = 0 }) {
  const { language, t, speak, stopSpeaking, setCalculatorDraft, calculatorDraft, setMode, lastCalculationSummary } =
    useApp();
  const navigate = useNavigate();

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [typedCommand, setTypedCommand] = useState('');
  const [sourceType, setSourceType] = useState(''); // 'SPEECH_RECOGNITION' | 'DEMO_CHIP' | 'TEXT_OR_DICTATION'
  const [assistantReply, setAssistantReply] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [pendingSlotPrompt, setPendingSlotPrompt] = useState(null);
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const handleClose = useCallback(() => {
    stopListening();
    onClose();
  }, [stopListening, onClose]);

  // Support Escape key to close drawer cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const executeParsedCommand = async (rawText, origin) => {
    const cleaned = String(rawText || '').trim();
    if (!cleaned) return;

    setTranscript(cleaned);
    setSourceType(origin);
    setNoticeMsg('');

    const parsed = parseVoiceCommand(cleaned);
    const originTag =
      origin === 'SPEECH_RECOGNITION'
        ? 'Live Speech Recognition'
        : origin === 'TEXT_OR_DICTATION'
          ? 'Typed / Keyboard Dictation'
          : 'Demo Sample Chip';

    if (parsed.intent === 'NAVIGATE' && parsed.targetRoute) {
      const destLabel = t(parsed.labelKey);
      const msg =
        language === 'hi'
          ? `${destLabel} खोल रहे हैं। (${originTag})`
          : language === 'mr'
            ? `${destLabel} उघडत आहे. (${originTag})`
            : `Opening ${destLabel}. (${originTag})`;
      setPendingSlotPrompt(null);
      setAssistantReply(msg);
      speak(msg);
      navigate(parsed.targetRoute);
      return;
    }

    if (parsed.intent === 'HELP') {
      const msg =
        language === 'hi'
          ? 'मंडीलेन्स में आपका स्वागत है। आप मंडी मुनाफा देखने, किसान समूह में जुड़ने, लाइव बोली देखने या गोदाम में फसल रखने के लिए बोल सकते हैं।'
          : language === 'mr'
            ? 'मंडीलेन्समध्ये स्वागत आहे. तुम्ही मंडी नफा पाहण्यासाठी, शेतकरी गटात सामील होण्यासाठी किंवा गोदाम साठवणुकीसाठी बोलू शकता.'
            : 'Welcome to MandiLens Bolkar Chalao. Say "I have 20 quintals of onion", "Show best mandi", "Read highest bid", or "Open warehouse".';
      setPendingSlotPrompt(null);
      setAssistantReply(msg);
      speak(msg);
      return;
    }

    if (parsed.intent === 'EXPLAIN_GRADE') {
      const msg =
        language === 'hi'
          ? 'ग्रेड A का मतलब अच्छी साइज, एक समान रंग, कम नुकसान और सही नमी है—जो प्रीमियम खरीदारों के लिए उपयुक्त है।'
          : language === 'mr'
            ? 'ग्रेड A म्हणजे चांगला आकार, एकसारखा रंग, योग्य ओलावा आणि कमी नुकसान—जे उत्तम दर्जाच्या खरेदीदारांसाठी योग्य असते.'
            : 'Grade A means good uniform size, proper moisture, and very little damage—suitable for premium buyers. Note: this is a general illustrative guide.';
      setPendingSlotPrompt(null);
      setAssistantReply(msg);
      speak(msg);
      navigate('/grading');
      return;
    }

    if (parsed.intent === 'READ_REMINDERS') {
      setPendingSlotPrompt(null);
      try {
        const res = await api.get('/reminders');
        const reminders = (res.data?.data?.reminders || []).filter((r) => r.status !== 'COMPLETED');
        const msg =
          reminders.length > 0
            ? `You have ${reminders.length} active or triggered alerts. Top alert: ${reminders[0].title}.`
            : 'You have no active reminders right now.';
        setAssistantReply(msg);
        speak(msg);
        navigate('/reminders');
      } catch {
        setAssistantReply('Opened Reminders & Alerts.');
        navigate('/reminders');
      }
      return;
    }

    if (parsed.intent === 'READ_BIDS') {
      setPendingSlotPrompt(null);
      try {
        const res = await api.get('/lots');
        const openLots = (res.data?.data?.lots || []).filter((l) => l.status === 'OPEN' && l.highest_bid);
        if (openLots.length > 0) {
          const top = openLots[0];
          const diff = top.highest_bid - (top.reference_price || 0);
          const msg = `${top.crop_name} Lot #${top.id} (${top.quantity} quintals): Highest buyer bid is ${formatINR(top.highest_bid)} per quintal, which is ${diff >= 0 ? formatINR(diff) + ' above' : formatINR(Math.abs(diff)) + ' below'} the reference mandi price of ${formatINR(top.reference_price)}.`;
          setAssistantReply(msg);
          speak(msg);
        } else {
          const msg = 'No open lots have buyer bids yet. Opening Live Bidding.';
          setAssistantReply(msg);
          speak(msg);
        }
        navigate('/bidding');
      } catch {
        navigate('/bidding');
      }
      return;
    }

    if (parsed.intent === 'CALCULATOR') {
      const nextCrop = parsed.entities.crop || calculatorDraft.crop || 'Onion';
      const nextGrade = parsed.entities.grade || calculatorDraft.grade || 'Grade A';
      const nextTransport = parsed.entities.transportType || calculatorDraft.transportType || 'Shared FPO Truck';
      const nextQty = parsed.entities.quantity || calculatorDraft.quantity;

      // Never invent missing essential quantity; prompt clearly if quantity is empty
      if (!nextQty) {
        setCalculatorDraft((prev) => ({
          ...prev,
          crop: nextCrop,
          grade: nextGrade,
          transportType: nextTransport,
        }));
        navigate('/mandis');
        const askMsg =
          language === 'hi'
            ? `${t(`crops.${nextCrop}`)} चुना गया। कृपया मात्रा बताएं—जैसे नीचे "20 क्विंटल" दबाएं या टाइप करें।`
            : language === 'mr'
              ? `${t(`crops.${nextCrop}`)} निवडले. कृपया प्रमाण सांगा—उदा. खाली "२० क्विंटल" दाबा किंवा टाइप करा.`
              : `Selected ${nextCrop} (${nextGrade}). How many quintals do you have? Tap a quantity below or enter it (e.g., "20 quintals").`;
        setPendingSlotPrompt(askMsg);
        setAssistantReply(askMsg);
        speak(askMsg);
        return;
      }

      setPendingSlotPrompt(null);
      setCalculatorDraft((prev) => ({
        ...prev,
        crop: nextCrop,
        grade: nextGrade,
        quantity: String(nextQty),
        transportType: nextTransport,
        autoRunSignal: prev.autoRunSignal + 1,
      }));
      navigate('/mandis');

      try {
        const calcRes = await api.post('/calculate-net-profit', {
          village: calculatorDraft.village || 'Niphad',
          crop: nextCrop,
          grade: nextGrade,
          quantity: Number(nextQty),
          transportType: nextTransport,
        });
        const best = calcRes.data?.data?.summary?.bestNetOption;
        if (best) {
          const msg = `Best option for ${nextQty} quintals ${nextCrop} (${nextGrade}) via ${nextTransport}: ${best.name} (${best.distanceKm} km). Estimated Net Take-Home is ${formatINR(best.netTakeHome)}, or ${formatINR(best.netPerQuintal)} per quintal.`;
          setAssistantReply(msg);
          speak(msg);
          return;
        }
      } catch {
        // fallback message below
      }

      const fallbackMsg = `Populated calculator with ${nextQty} quintals of ${nextCrop} (${nextGrade}) using ${nextTransport}.`;
      setAssistantReply(fallbackMsg);
      speak(fallbackMsg);
      return;
    }

    if (/profit|take-home|मुनाफा|नफा/.test(cleaned.toLowerCase()) && lastCalculationSummary?.bestNetOption) {
      const b = lastCalculationSummary.bestNetOption;
      const msg = `Your best estimated net take-home is ${formatINR(b.netTakeHome)} at ${b.name}.`;
      setAssistantReply(msg);
      speak(msg);
      return;
    }

    const unknownMsg =
      language === 'hi'
        ? 'मैं यह कमांड समझ नहीं पाया। कृपया नीचे दिए गए उदाहरण चिप्स दबाएं या "20 क्विंटल प्याज" बोलें/लिखें।'
        : language === 'mr'
          ? 'हा आदेश समजला नाही. कृपया खालील उदाहरण बटने दाबा किंवा "२० क्विंटल कांदा" बोला/लिहा.'
          : 'I could not match that command. Try typing or saying "I have 20 quintals of onion" or tap one of the sample chips below.';
    setAssistantReply(unknownMsg);
    speak(unknownMsg);
  };

  const startListening = useCallback(() => {
    setNoticeMsg('');
    if (!SpeechRecognition) {
      setNoticeMsg(
        'Live browser SpeechRecognition is unavailable in this browser. Use keyboard voice dictation in the box below or tap any sample chip.'
      );
      setTimeout(() => inputRef.current?.focus(), 50);
      return;
    }

    try {
      stopSpeaking();
      const recognition = new SpeechRecognition();
      const langMap = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };
      recognition.lang = langMap[language] || 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setListening(true);
      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (spoken) {
          executeParsedCommand(spoken, 'SPEECH_RECOGNITION');
        }
      };
      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setNoticeMsg(
            'Microphone permission is blocked in this browser. Allow mic access, use keyboard dictation in the box below, or tap a sample chip.'
          );
        } else if (event.error === 'no-speech') {
          setNoticeMsg('No speech detected. Tap "Tap & Speak" again and speak clearly, or tap a sample chip below.');
        } else if (event.error === 'network') {
          setNoticeMsg(
            'Browser cloud speech service is unreachable in this browser environment (network). You can type/dictate in the command box below or tap any sample chip.'
          );
        } else {
          setNoticeMsg(
            `Browser speech recognition unavailable (${event.error}). Type/dictate in the box below or tap any sample chip.`
          );
        }
      };
      recognition.onend = () => setListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setNoticeMsg('Could not start browser microphone. Use the command box below or tap any sample chip.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SpeechRecognition, language, stopSpeaking]);

  // Auto-start listening when triggered from the floating Tap & Speak button
  useEffect(() => {
    if (isOpen && autoStartSignal > 0) {
      startListening();
    }
  }, [isOpen, autoStartSignal, startListening]);

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    if (!typedCommand.trim()) return;
    const cmd = typedCommand.trim();
    setTypedCommand('');
    executeParsedCommand(cmd, 'TEXT_OR_DICTATION');
  };

  const chips = SAMPLE_CHIPS[language] || SAMPLE_CHIPS.en;

  return (
    <>
      {/* Floating Bottom-Center Microphone Button */}
      <div className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-40">
        <button
          type="button"
          onClick={() => {
            setMode('voice');
            onOpen(true);
          }}
          className="flex items-center gap-2 px-5 py-3 rounded-full bg-orange-500 hover:bg-orange-600 text-white font-bold shadow-xl border-4 border-white transition-transform hover:scale-105 cursor-pointer"
          aria-label={t('tapAndSpeak')}
        >
          <Mic className="w-6 h-6" />
          <span className="text-base">{t('tapAndSpeak')}</span>
        </button>
      </div>

      {/* Expandable Bolkar Chalao Voice Assistant Drawer */}
      {isOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bolkar Chalao Voice Assistant"
        >
          <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl shadow-2xl border border-orange-200 p-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Bolkar Chalao — {t('nav.voice')}</h2>
                  <p className="text-xs text-gray-600">
                    Language: {language === 'hi' ? 'हिन्दी (hi-IN)' : language === 'mr' ? 'मराठी (mr-IN)' : 'English (en-IN)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-2 rounded-lg hover:bg-gray-100 text-gray-700 cursor-pointer"
                aria-label="Close Voice Assistant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mic Action Area */}
            <div className="flex flex-col items-center justify-center py-4 bg-orange-50/70 rounded-2xl border border-orange-200 mb-4 px-4 text-center">
              {!listening ? (
                <button
                  type="button"
                  onClick={startListening}
                  className="touch-btn bg-orange-500 hover:bg-orange-600 text-white px-7 py-3.5 rounded-full text-lg shadow-lg"
                >
                  <Mic className="w-6 h-6" />
                  {t('tapAndSpeak')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopListening}
                  className="touch-btn bg-red-600 hover:bg-red-700 text-white px-7 py-3.5 rounded-full text-lg shadow-lg animate-pulse"
                >
                  <MicOff className="w-6 h-6" />
                  {t('stopListening')} ({t('listening')})
                </button>
              )}

              {/* Direct Command / Keyboard Voice-Typing Input */}
              <form onSubmit={handleTypedSubmit} className="w-full mt-3 flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder="Or type / use keyboard mic (e.g. 20 quintals onion)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-orange-300 bg-white text-sm"
                />
                <button
                  type="submit"
                  className="touch-btn bg-emerald-700 hover:bg-emerald-800 text-white px-4 text-sm"
                  aria-label="Run command"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>

            {noticeMsg && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2">
                <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <span>{noticeMsg}</span>
              </div>
            )}

            {transcript && (
              <div className="mb-4 p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Command Input</span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      sourceType === 'SPEECH_RECOGNITION'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {sourceType === 'SPEECH_RECOGNITION'
                      ? 'Live Speech Recognition'
                      : sourceType === 'TEXT_OR_DICTATION'
                        ? 'Typed / Keyboard Dictation'
                        : 'Demo Simulation Chip'}
                  </span>
                </div>
                <p className="font-semibold text-gray-900">“{transcript}”</p>
                {assistantReply && (
                  <div className="pt-2 border-t border-gray-200 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 text-sm text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{assistantReply}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => speak(assistantReply)}
                        className="p-2 rounded-lg bg-amber-100 text-amber-900 shrink-0 cursor-pointer"
                        aria-label={t('listenBtn')}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      <span>View Updated Page</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {pendingSlotPrompt && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm space-y-2">
                <div>
                  <strong>Missing Info Needed:</strong> {pendingSlotPrompt}
                </div>
                <div className="flex flex-wrap gap-2">
                  {['10 quintals', '20 quintals', '50 quintals'].map((qChip) => (
                    <button
                      key={qChip}
                      type="button"
                      onClick={() => executeParsedCommand(qChip, 'DEMO_CHIP')}
                      className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-950 font-bold text-xs hover:bg-amber-100 cursor-pointer"
                    >
                      {qChip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Sample Voice Command Chips */}
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-gray-700 mb-2">
                <Sparkles className="w-4 h-4 text-orange-500" />
                <span>Try Sample Voice Commands (Demo Fallback):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => executeParsedCommand(chip, 'DEMO_CHIP')}
                    className="text-left px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-sm font-medium cursor-pointer"
                  >
                    “{chip}”
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
