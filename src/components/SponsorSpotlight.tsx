import React, { useCallback, useEffect, useState } from 'react';
import { Award, Check, Copy, Volume2, X } from 'lucide-react';
import { studioAudio } from '../audio/AudioEngine';

const GoldenCrest: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <defs>
      <linearGradient id="hdGoldRing" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF3C7" />
        <stop offset="42%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id="hdInnerFill" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#262015" />
        <stop offset="100%" stopColor="#12141C" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="21" fill="url(#hdInnerFill)" stroke="url(#hdGoldRing)" strokeWidth="1.75" />
    <circle cx="24" cy="24" r="16.5" stroke="#FBBF24" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="3 3" />
    <rect x="14.5" y="21" width="2.6" height="8" rx="1.3" fill="url(#hdGoldRing)" />
    <rect x="19.2" y="16" width="2.6" height="16" rx="1.3" fill="url(#hdGoldRing)" />
    <rect x="23.9" y="13" width="2.8" height="22" rx="1.4" fill="#FEF3C7" />
    <rect x="28.8" y="17.5" width="2.6" height="13" rx="1.3" fill="url(#hdGoldRing)" />
    <rect x="33.5" y="21.5" width="2.4" height="7" rx="1.2" fill="url(#hdGoldRing)" />
  </svg>
);

export const SponsorSpotlight: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isChimePlaying, setIsChimePlaying] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const playGoldenSignature = useCallback(() => {
    setIsChimePlaying(true);
    // Warm Cmaj9 signature chime across Piano & Strings
    const notes = [60, 64, 67, 71, 74];
    notes.forEach((midi, idx) => {
      window.setTimeout(() => {
        studioAudio.playLiveNotes('piano', [midi]);
        if (idx === 0 || idx === 3) {
          studioAudio.playLiveNotes('strings', [midi]);
        }
      }, idx * 75);
    });
    window.setTimeout(() => {
      setIsChimePlaying(false);
    }, 900);
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  return (
    <>
      <section
        aria-label="Official Studio Sponsor"
        className="relative overflow-hidden rounded-xl border border-amber-400/35 bg-[#12141C] shadow-[0_10px_36px_-18px_rgba(245,158,11,0.45)]"
      >
        {/* Warm champagne spotlight wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_20%,rgba(245,158,11,0.20),transparent_58%),radial-gradient(ellipse_at_88%_90%,rgba(251,191,36,0.11),transparent_52%)]"
        />

        {/* Top precision gold rim highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/85 to-transparent"
        />

        {/* Subtle compositor-only metallic sheen sweep */}
        <div
          aria-hidden="true"
          className="sponsor-light-sweep pointer-events-none absolute inset-y-0 left-0 w-44 bg-gradient-to-r from-transparent via-amber-200/15 to-transparent"
        />

        <div className="relative px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Official Brand Crest & Highlighted Credit */}
          <div className="flex items-center gap-4 min-w-0">
            {logoFailed ? (
              <GoldenCrest size={48} />
            ) : (
              <div className="h-14 w-[84px] sm:h-16 sm:w-[96px] rounded-lg overflow-hidden border border-amber-400/40 bg-[#000814] flex items-center justify-center shrink-0 shadow-[0_4px_16px_rgba(245,158,11,0.2)]">
                <img
                  src="/assets/aistudio/Khmer_Gold_Pleng_Studio_Emblem_754db9a9.png"
                  alt="Pleng Studio Official Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200/85 font-medium">
                <span>អ្នកឧបត្ថម្ភផ្លូវការ</span>
                <span aria-hidden="true" className="text-amber-400/50">·</span>
                <span>Official Studio Sponsor</span>
              </div>

              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="sponsor-gold-text text-lg sm:text-2xl font-bold tracking-[0.06em] leading-tight">
                  SPONSORED BY HOUT DARA
                </h2>
              </div>

              <p className="text-xs text-slate-300/90 mt-1 line-clamp-1">
                គាំទ្រការបង្កើតតន្ត្រី និង Mix ភ្លេងគុណភាពខ្ពស់សម្រាប់អ្នកប្រើប្រាស់គ្រប់រូប
              </p>
            </div>
          </div>

          {/* Right: Interactive Audio Chime & Sponsor Showcase Modal Trigger */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={playGoldenSignature}
              className={`min-h-[40px] px-4 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                isChimePlaying
                  ? 'bg-amber-500/25 border-amber-300 text-amber-200'
                  : 'bg-[#1A1D28] hover:bg-[#232736] border-amber-400/30 text-amber-200'
              }`}
            >
              <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{isChimePlaying ? 'កំពុងបន្លឺសំឡេង...' : 'ស្តាប់ភ្លេងស្វាគមន៍'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400 hover:from-amber-300 hover:to-amber-400 text-[#0D0F14] font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-[0_4px_18px_rgba(245,158,11,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>ព័ត៌មានអ្នកឧបត្ថម្ភ</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sponsor Tribute Spotlight Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sponsor-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl bg-[#131620] border border-amber-400/40 shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_center,rgba(245,158,11,0.18),transparent_62%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300 to-transparent"
            />

            <div className="relative p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {logoFailed ? (
                    <GoldenCrest size={52} />
                  ) : (
                    <div className="h-14 w-[84px] rounded-lg overflow-hidden border border-amber-400/40 bg-[#000814] flex items-center justify-center shrink-0">
                      <img
                        src="/assets/aistudio/Khmer_Gold_Pleng_Studio_Emblem_754db9a9.png"
                        alt="Pleng Studio Official Logo"
                        referrerPolicy="no-referrer"
                        onError={() => setLogoFailed(true)}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <div>
                    <div className="text-xs text-amber-300/90 font-medium">
                      អ្នកឧបត្ថម្ភកម្មវិធីផ្លូវការ · Pleng Studio
                    </div>
                    <h3
                      id="sponsor-modal-title"
                      className="sponsor-gold-text text-xl sm:text-2xl font-bold tracking-[0.05em] mt-0.5"
                    >
                      SPONSORED BY HOUT DARA
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close sponsor details"
                  className="w-10 h-10 rounded-lg bg-[#1C202E] hover:bg-[#262B3D] text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="h-px bg-gradient-to-r from-amber-400/35 via-white/10 to-transparent" />

              <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
                <p>
                  សូមថ្លែងអំណរគុណយ៉ាងជ្រាលជ្រៅចំពោះ{' '}
                  <strong className="text-amber-300 font-semibold">HOUT DARA</strong>{' '}
                  ដែលបានឧបត្ថម្ភគាំទ្រការអភិវឌ្ឍកម្មវិធីបង្កើតភ្លេង{' '}
                  <strong className="text-white">Pleng Studio</strong> ឱ្យអ្នកប្រើប្រាស់គ្រប់រូបអាចបង្កើត
                  Mix ចង្វាក់ ស្គរ បាស់ សាប់បាស់ ហ្គីតា ព្យាណូ String & Pad Lead និងក្បាលចាក់ DJ បានដោយសេរី និងងាយស្រួល។
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-1">
                  <span>Multi-Track DAW</span>
                  <span aria-hidden="true">/</span>
                  <span>DJ Dual-Deck Mix</span>
                  <span aria-hidden="true">/</span>
                  <span>WAV Studio Export</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={playGoldenSignature}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1C202E] hover:bg-[#252A3C] border border-amber-400/30 text-amber-200 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4 text-amber-400" />
                  <span>ស្តាប់ភ្លេងស្វាគមន៍</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1C202E] hover:bg-[#252A3C] border border-white/10 text-slate-200 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>បានចម្លងតំណ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-300" />
                      <span>ចែករំលែកកម្មវិធី</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                >
                  បន្តបង្កើតភ្លេង
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
