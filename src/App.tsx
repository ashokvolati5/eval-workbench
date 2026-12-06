import { motion, useReducedMotion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { GithubMark } from './ui/GithubMark';
import { RaceMini } from './ui/RaceMini';
import { useTheme } from './ui/theme';

const REPO_URL = 'https://github.com/ashokvolati5/eval-workbench';

export function App() {
  const [theme, toggleTheme] = useTheme();
  const reduced = useReducedMotion();
  const rise = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay },
        };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between py-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--accent)] text-[var(--accent-ink)]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M2 12V6M6 12V3M10 12V8M14 12V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Eval Workbench</span>
        </div>
        <div className="flex items-center gap-1">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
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

      <main className="flex flex-1 flex-col justify-center gap-12 pb-16 pt-6 sm:pt-12">
        <div className="max-w-2xl">
          <motion.p
            {...rise(0)}
            className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--muted)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--v2)]" aria-hidden />
            Open source · MIT · runs in your browser
          </motion.p>
          <motion.h1
            {...rise(0.06)}
            className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-6xl"
          >
            Pick the right prompt and model.{' '}
            <span className="text-[var(--muted)]">With evidence.</span>
          </motion.h1>
          <motion.p {...rise(0.12)} className="mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Race prompts and Claude models head to head on your own test cases. See quality, latency and cost side by
            side, then get a recommendation you can defend.
          </motion.p>
          <motion.div {...rise(0.18)} className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-ink)] transition-transform hover:-translate-y-px active:translate-y-0"
            >
              <GithubMark />
              Star on GitHub
            </a>
            <span className="text-sm text-[var(--muted)]">Live demo coming soon. The run engine is built and tested.</span>
          </motion.div>
        </div>

        <motion.div {...rise(0.26)}>
          <RaceMini />
        </motion.div>
      </main>
    </div>
  );
}
