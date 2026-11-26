import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Map, Trophy, Crosshair, Zap, ChevronRight, ChevronLeft, ArrowRight } from 'lucide-react';

interface OnboardingScreenProps {
  onComplete: () => void;
}

interface SlideData {
  title: string;
  subtitle: string;
  description: string;
  icon: React.ReactNode;
  accentColor: string;
  stats: { label: string; value: string }[];
}

const slides: SlideData[] = [
  {
    title: 'CLAIM YOUR TERRITORY',
    subtitle: 'Transform Every Run',
    description: 'Your city is the game board. Run to capture territory and build your empire. The more you run, the bigger your kingdom grows.',
    icon: <Map className="w-12 h-12" />,
    accentColor: '#00E5FF',
    stats: [{ label: 'Territory', value: 'EXPAND' }, { label: 'Empire', value: 'BUILD' }],
  },
  {
    title: 'CHASE THE LEADERBOARD',
    subtitle: 'Compete & Conquer',
    description: 'Real-time global rankings. Challenge friends and rivals. Every kilometer counts towards your dominance.',
    icon: <Trophy className="w-12 h-12" />,
    accentColor: '#FF3CAC',
    stats: [{ label: 'Rank', value: 'CLIMB' }, { label: 'Glory', value: 'EARN' }],
  },
  {
    title: 'GPS TERRITORY MAPPING',
    subtitle: 'Precision Tracking',
    description: 'Advanced GPS technology maps your run in real-time. Watch as your territory expands with every step you take.',
    icon: <Crosshair className="w-12 h-12" />,
    accentColor: '#7B2FFF',
    stats: [{ label: 'Real-time', value: 'TRACK' }, { label: 'Area', value: 'CAPTURE' }],
  },
  {
    title: 'READY TO DOMINATE?',
    subtitle: 'Start Building Now',
    description: 'Your empire awaits. Put on your shoes and start claiming territory today. The city is yours for the taking.',
    icon: <Zap className="w-12 h-12" />,
    accentColor: '#FFB800',
    stats: [{ label: 'Start', value: 'NOW' }, { label: 'Empire', value: 'AWAITS' }],
  },
];

export function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [current, setCurrent] = useState(0);
  const slide = slides[current];
  const isLast = current === slides.length - 1;

  const next = () => (isLast ? onComplete() : setCurrent(current + 1));
  const prev = () => current > 0 && setCurrent(current - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current]);

  return (
    <div className="fixed inset-0 z-[9999] overflow-hidden" style={{ backgroundColor: '#080B12' }}>
      <div
        className="absolute inset-0 opacity-40 transition-colors duration-500"
        style={{ background: `radial-gradient(ellipse 80% 50% at 50% 0%, ${slide.accentColor}20, transparent)` }}
      />

      <div className="relative h-full flex flex-col">
        <div className="absolute top-12 right-6 z-10">
          <button
            onClick={onComplete}
            className="px-4 py-2 text-xs font-medium text-white/40 hover:text-white transition-colors"
          >
            Skip
          </button>
        </div>

        <div className="flex-1 flex items-center justify-center px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col items-center text-center"
            >
              <div className="relative mb-8" style={{ color: slide.accentColor }}>
                <div className="absolute inset-0 blur-2xl scale-150" style={{ backgroundColor: `${slide.accentColor}40` }} />
                <div className="relative w-24 h-24 rounded-3xl bg-white/[0.05] border border-white/10 flex items-center justify-center backdrop-blur-xl">
                  {slide.icon}
                </div>
              </div>

              <span className="text-sm font-bold tracking-[0.3em] uppercase mb-3" style={{ color: slide.accentColor }}>
                {slide.subtitle}
              </span>

              <h2 className="text-[32px] font-bold text-white mb-6 tracking-tight leading-tight">
                {slide.title}
              </h2>

              <div className="flex gap-6 mb-6">
                {slide.stats.map((stat) => (
                  <div key={stat.label} className="text-center">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-1">{stat.label}</p>
                    <p className="text-lg font-bold" style={{ color: slide.accentColor }}>{stat.value}</p>
                  </div>
                ))}
              </div>

              <p className="text-sm text-white/60 max-w-[280px] leading-relaxed">
                {slide.description}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="pb-12 px-8">
          <div className="flex justify-center mb-6">
            <div className="flex gap-2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrent(i)}
                  className={`h-1 rounded-full transition-all duration-300 ${i === current ? 'w-8 bg-white' : 'w-2 bg-white/30'}`}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {current > 0 ? (
              <button
                onClick={prev}
                className="w-14 h-14 rounded-full border border-white/20 flex items-center justify-center text-white/60 hover:text-white hover:border-white/40 transition-colors"
                aria-label="Previous"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-14 h-14" />
            )}

            <button
              onClick={next}
              className="flex-1 h-14 rounded-full flex items-center justify-center gap-3 font-bold text-sm uppercase tracking-wider transition-transform active:scale-[0.98]"
              style={{ backgroundColor: slide.accentColor, color: '#000' }}
            >
              {isLast ? <>Start Running <ArrowRight className="w-5 h-5" /></> : <>Continue <ChevronRight className="w-5 h-5" /></>}
            </button>
          </div>

          <div className="mt-4 text-center">
            <span className="text-xs font-medium tracking-wider" style={{ color: slide.accentColor }}>
              {current + 1} / {slides.length}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
