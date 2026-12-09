import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, QrCode, Volume2, X } from 'lucide-react';
import { studioAudio } from '../audio/AudioEngine';

const SHARE_URL = 'https://pleng-studio.vercel.app/';
const ABA_QR_SRC = '/assets/aistudio/photo_2026-12-09_15-54-13_b084be32.jpg';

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

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const SponsorSpotlight: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isChimePlaying, setIsChimePlaying] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState<'khr' | 'usd' | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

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
    const ok = await copyTextSafe(SHARE_URL);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    }
  }, []);

  const handleCopyAccount = useCallback(async (type: 'khr' | 'usd', value: string) => {
    const ok = await copyTextSafe(value);
    if (ok) {
      setCopiedAccount(type);
      window.setTimeout(() => setCopiedAccount(null), 2000);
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

        <div className="relative px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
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

          {/* Right: Interactive Actions (Audio Chime, Share URL, Support & ABA QR) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={playGoldenSignature}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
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
              <QrCode className="w-4 h-4 shrink-0" />
              <span>គាំទ្រ &amp; ABA QR</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sponsor & ABA QR Spotlight Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sponsor-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#131620] border border-amber-400/40 shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_center,rgba(245,158,11,0.16),transparent_60%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300 to-transparent"
            />

            <div className="relative p-5 sm:p-6 space-y-5">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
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
                  <div className="min-w-0">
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

              {/* Standard Two-Column QR + Appreciation & Share Layout */}
              <div className="grid grid-cols-1 md:grid-cols-[248px_1fr] gap-6 items-start">
                {/* Left Column: Standard Framed ABA QR */}
                <div className="flex flex-col items-center">
                  <div className="w-full max-w-[248px] rounded-xl overflow-hidden border border-amber-400/40 bg-[#0A1E36] shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                    {qrFailed ? (
                      <div className="aspect-[3/4] flex flex-col items-center justify-center p-6 text-center text-slate-300 text-xs space-y-2">
                        <QrCode className="w-10 h-10 text-amber-400" />
                        <span className="font-semibold text-white">ABA KHQR · DARA HOUT</span>
                        <span className="font-mono-tabular">KHR: 004 072 597</span>
                        <span className="font-mono-tabular">USD: 004 072 582</span>
                      </div>
                    ) : (
                      <img
                        src={ABA_QR_SRC}
                        alt="ABA KHQR របស់ DARA HOUT"
                        referrerPolicy="no-referrer"
                        onError={() => setQrFailed(true)}
                        className="w-full h-auto block object-cover"
                      />
                    )}
                  </div>

                  <a
                    href={ABA_QR_SRC}
                    download="ABA-QR-HOUT-DARA.jpg"
                    className="mt-3 min-h-[38px] w-full max-w-[248px] px-3.5 py-2 rounded-lg bg-[#1C202E] hover:bg-[#252A3C] border border-white/10 text-slate-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>រក្សាទុករូប ABA QR</span>
                  </a>
                </div>

                {/* Right Column: Account Details and Share Link */}
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-amber-300">
                      ស្កេន ABA KHQR ដើម្បីគាំទ្រ និងលើកទឹកចិត្ត
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      រួមចំណែកគាំទ្រអ្នកឧបត្ថម្ភផ្លូវការ HOUT DARA ដើម្បីបន្តអភិវឌ្ឍន៍ Pleng Studio ឱ្យកាន់តែល្អប្រសើរ។
                    </p>
                  </div>

                  <div className="h-px bg-white/[0.08]" />

                  {/* Standard Tabular Account Numbers */}
                  <div className="space-y-2 text-xs sm:text-sm">
                    <div className="flex items-center justify-between gap-3 py-1">
                      <span className="text-slate-400">ឈ្មោះគណនី ABA</span>
                      <span className="font-semibold text-white">DARA HOUT</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-1 border-t border-white/[0.06]">
                      <span className="text-slate-400">គណនី KHR (រៀល)</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-semibold text-amber-300">
                          004 072 597
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount('khr', '004072597')}
                          aria-label="Copy KHR account number"
                          className="px-2 py-1 rounded bg-[#1C202E] hover:bg-[#262B3D] text-xs text-slate-300 flex items-center gap-1 transition-colors"
                        >
                          {copiedAccount === 'khr' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 py-1 border-t border-white/[0.06]">
                      <span className="text-slate-400">គណនី USD (ដុល្លារ)</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-semibold text-amber-300">
                          004 072 582
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount('usd', '004072582')}
                          aria-label="Copy USD account number"
                          className="px-2 py-1 rounded bg-[#1C202E] hover:bg-[#262B3D] text-xs text-slate-300 flex items-center gap-1 transition-colors"
                        >
                          {copiedAccount === 'usd' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="h-px bg-white/[0.08]" />

                  {/* Web App Share URL Row */}
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-400">តំណភ្ជាប់កម្មវិធី Web App ផ្លូវការ</div>
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0D0F14] border border-white/[0.08]">
                      <span className="font-mono-tabular text-xs text-amber-200 truncate">
                        {SHARE_URL}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyShareLink}
                        className="shrink-0 text-xs font-medium text-amber-300 hover:text-amber-200 flex items-center gap-1 whitespace-nowrap"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">បានចម្លង</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>ចម្លងតំណ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Appreciation Message Directly Below QR */}
              <div className="pt-4 border-t border-amber-400/20">
                <p className="text-xs sm:text-sm text-amber-100/95 leading-relaxed text-center max-w-xl mx-auto">
                  «សូមអរគុណយ៉ាងជ្រាលជ្រៅចំពោះការគាំទ្រ និងការចំណាយថវិកាលើកទឹកចិត្តដល់ខ្ញុំ។
                  កម្លាំងចិត្តនេះ គឺជាកម្លាំងជំរុញដ៏សំខាន់ដើម្បីឱ្យខ្ញុំបន្តអភិវឌ្ឍន៍ និង Update Pleng Studio
                  ឱ្យកាន់តែប្រសើរឡើងថែមទៀត។»
                </p>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>Multi-Track DAW</span>
                  <span aria-hidden="true">/</span>
                  <span>DJ Dual-Deck Mix</span>
                  <span aria-hidden="true">/</span>
                  <span>WAV Studio Export</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={playGoldenSignature}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1C202E] hover:bg-[#252A3C] border border-amber-400/30 text-amber-200 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <span>ស្តាប់ភ្លេងស្វាគមន៍</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1C202E] hover:bg-[#252A3C] border border-white/10 text-slate-200 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span className="text-emerald-300">បានចម្លងតំណ</span>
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
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                  >
                    បន្តបង្កើតភ្លេង
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
