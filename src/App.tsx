import { motion, useReducedMotion } from 'framer-motion';
import { Moon, Play, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { loadDemoFixture, type Fixture } from './demo/fixture';
import { useStore, type Step } from './state/store';
import { GithubMark } from './ui/GithubMark';
import { Race } from './ui/Race';
import { RaceMini } from './ui/RaceMini';
import { Results } from './ui/Results';
import { Setup } from './ui/Setup';
import { useTheme } from './ui/theme';

const REPO_URL = 'https://github.com/ashokvolati5/eval-workbench';

function Home() {
  const reduced = useReducedMotion();
  const { loadSample, setSimulated, startRun, startReplay, go } = useStore();
  // A real recording, when one is bundled, replaces the simulated demo.
  const [fixture, setFixture] = useState<Fixture | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadDemoFixture().then((fx) => !cancelled && setFixture(fx));
    return () => {
      cancelled = true;
    };
  }, []);
  const rise = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay },
        };

  const runDemo = () => {
    if (fixture) {
      void startReplay(fixture);
      return;
    }
    loadSample();
    setSimulated(true);
    void startRun();
  };

  return (
    <div className="flex flex-1 flex-col justify-center gap-12 pb-16 pt-6 sm:pt-12">
      <div className="max-w-2xl">
        <motion.p {...rise(0)} className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--muted)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)]" aria-hidden />
          Open source · MIT · runs in your browser
        </motion.p>
        <motion.h1 {...rise(0.06)} className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
          Pick the right prompt and model. <span className="text-[var(--muted)]">With evidence.</span>
        </motion.h1>
        <motion.p {...rise(0.12)} className="mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
          Race prompts and models (Claude or open models on Groq) head to head on your own test cases. See quality, latency and cost side by side,
          then get a recommendation you can defend.
        </motion.p>
        <motion.div {...rise(0.18)} className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={runDemo}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-ink)] transition-transform hover:-translate-y-px active:translate-y-0"
          >
            <Play size={15} aria-hidden /> Run the demo
          </button>
          <button
            type="button"
            onClick={() => {
              setSimulated(false);
              go('setup');
            }}
            className="inline-flex h-11 items-center rounded-xl border border-[var(--line)] px-5 text-sm transition-colors hover:bg-[var(--surface-2)]"
          >
            Use your own key
          </button>
        </motion.div>
        <motion.p {...rise(0.22)} className="mt-4 max-w-md text-xs text-[var(--muted)]">
          {fixture
            ? `The demo replays a real run recorded on ${new Date(fixture.recordedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}. No API calls, no key needed.`
            : 'The demo is simulated: synthetic outputs and timings, no API calls, no key needed.'}
        </motion.p>
      </div>
      <motion.div {...rise(0.26)}>
        <RaceMini />
      </motion.div>
    </div>
  );
}

const STEPS: { id: Exclude<Step, 'home'>; label: string }[] = [
  { id: 'setup', label: 'Setup' },
  { id: 'race', label: 'Race' },
  { id: 'results', label: 'Results' },
];

export function App() {
  const [theme, toggleTheme] = useTheme();
  const { step, go, run } = useStore();

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between gap-4 py-6">
        <button type="button" onClick={() => go('home')} className="flex items-center gap-2.5" aria-label="Eval Workbench home">
          <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--accent)] text-[var(--accent-ink)]">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M2 12V6M6 12V3M10 12V8M14 12V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Eval Workbench</span>
        </button>

        {step !== 'home' && (
          <nav aria-label="Steps" className="hidden items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)]/80 p-1 sm:flex">
            {STEPS.map((s) => {
              const disabled = s.id === 'race' ? step !== 'race' : s.id === 'results' && !run;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  aria-current={step === s.id ? 'step' : undefined}
                  onClick={() => go(s.id)}
                  className={`h-8 rounded-lg px-3.5 text-sm transition-colors disabled:opacity-35 ${step === s.id ? 'bg-[var(--surface-2)] font-medium' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-1">
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
            <GithubMark />
            <span className="hidden sm:inline">Source</span>
          </a>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            {theme === 'dark' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col pb-16">
        {step === 'home' && <Home />}
        {step === 'setup' && <Setup />}
        {step === 'race' && <Race />}
        {step === 'results' && <Results />}
      </main>
    </div>
  );
}
