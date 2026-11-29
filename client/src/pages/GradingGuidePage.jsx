import React from 'react';
import { Award, CheckCircle2, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import ListenButton from '../components/ListenButton';

function ProduceIllustration({ grade }) {
  const color = grade === 'A' ? '#16a34a' : grade === 'B' ? '#d97706' : '#dc2626';
  const bg = grade === 'A' ? '#dcfce7' : grade === 'B' ? '#fef3c7' : '#fee2e2';

  return (
    <div
      className="w-full h-36 rounded-2xl flex items-center justify-center mb-4 border"
      style={{ backgroundColor: bg, borderColor: color + '44' }}
    >
      <svg viewBox="0 0 180 90" className="w-44 h-24" aria-hidden="true">
        {grade === 'A' && (
          <>
            <circle cx="45" cy="48" r="22" fill="#a855f7" stroke="#6b21a8" strokeWidth="2.5" />
            <path d="M45 26 Q45 14 52 12" stroke="#15803d" strokeWidth="3" fill="none" />
            <circle cx="90" cy="48" r="22" fill="#a855f7" stroke="#6b21a8" strokeWidth="2.5" />
            <path d="M90 26 Q90 14 97 12" stroke="#15803d" strokeWidth="3" fill="none" />
            <circle cx="135" cy="48" r="22" fill="#a855f7" stroke="#6b21a8" strokeWidth="2.5" />
            <path d="M135 26 Q135 14 142 12" stroke="#15803d" strokeWidth="3" fill="none" />
          </>
        )}
        {grade === 'B' && (
          <>
            <circle cx="45" cy="50" r="19" fill="#c084fc" stroke="#7e22ce" strokeWidth="2" />
            <ellipse cx="92" cy="48" rx="22" ry="17" fill="#c084fc" stroke="#7e22ce" strokeWidth="2" />
            <circle cx="136" cy="52" r="15" fill="#c084fc" stroke="#7e22ce" strokeWidth="2" />
          </>
        )}
        {grade === 'C' && (
          <>
            <ellipse cx="44" cy="52" rx="14" ry="18" fill="#d8b4fe" stroke="#6b21a8" strokeWidth="2" />
            <circle cx="90" cy="54" r="12" fill="#d8b4fe" stroke="#6b21a8" strokeWidth="2" />
            <path d="M84 50 L96 58" stroke="#991b1b" strokeWidth="2.5" />
            <ellipse cx="134" cy="48" rx="19" ry="13" fill="#d8b4fe" stroke="#6b21a8" strokeWidth="2" />
            <circle cx="138" cy="46" r="3" fill="#991b1b" />
          </>
        )}
      </svg>
    </div>
  );
}

export default function GradingGuidePage() {
  const { t } = useApp();

  const grades = [
    {
      code: 'A',
      title: t('grading.gradeATitle'),
      badge: 'Highest Buyer Demand',
      borderClass: 'border-emerald-500 bg-emerald-50/30',
      badgeClass: 'bg-emerald-100 text-emerald-800',
      points: [
        'Good, uniform size across the batch',
        'Clean, bright appearance with natural skin',
        'Dry and proper moisture — not wet or sprouting',
        'Very little bruising, cuts, or damage',
        'Suitable for premium direct buyers and export lots',
      ],
    },
    {
      code: 'B',
      title: t('grading.gradeBTitle'),
      badge: 'Standard Market Quality',
      borderClass: 'border-amber-400 bg-amber-50/30',
      badgeClass: 'bg-amber-100 text-amber-900',
      points: [
        'Medium size with some size variation',
        'Acceptable moisture level for transport',
        'Minor surface marks or outer skin variation',
        'Few damaged pieces (sorted out before packing)',
        'Suitable for standard APMC mandis and wholesale buyers',
      ],
    },
    {
      code: 'C',
      title: t('grading.gradeCTitle'),
      badge: 'Economy / Local Sale',
      borderClass: 'border-red-300 bg-red-50/30',
      badgeClass: 'bg-red-100 text-red-800',
      points: [
        'Smaller or irregular produce sizes',
        'More visible blemishes, splits, or uneven shape',
        'Higher moisture or quality variation',
        'Usually receives a lower selling price',
        'Best sold locally or sorted before pooling with Grade A/B',
      ],
    },
  ];

  return (
    <div className="space-y-5">
      <div className="card-surface p-5">
        <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
          <Award className="w-7 h-7 text-emerald-700" />
          {t('grading.title')}
        </h1>
        <p className="text-gray-600 mt-1">{t('grading.subtitle')}</p>
        <div className="mt-3 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm flex items-start gap-2">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <span>
            These descriptions are general illustrative guides in simple words. Actual buyer and crop-specific quality standards may vary and should not be treated as official government grading rules.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {grades.map((g) => {
          const speech = `${g.title}. ${g.points.join('. ')}.`;
          return (
            <div key={g.code} className={`card-surface p-5 border-2 ${g.borderClass} flex flex-col`}>
              <ProduceIllustration grade={g.code} />
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${g.badgeClass}`}>{g.badge}</span>
                <ListenButton text={speech} />
              </div>
              <h2 className="text-xl font-extrabold text-gray-900 mb-3">{g.title}</h2>
              <ul className="space-y-2.5 text-sm text-gray-700 flex-1">
                {g.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
