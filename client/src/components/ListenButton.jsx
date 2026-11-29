import React from 'react';
import { Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ListenButton({ text, className = '', label }) {
  const { speak, t } = useApp();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        speak(text);
      }}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-sm cursor-pointer transition-colors ${className}`}
      aria-label={label || t('listenBtn')}
    >
      <Volume2 className="w-4 h-4 shrink-0" />
      <span>{label || t('listenBtn')}</span>
    </button>
  );
}
