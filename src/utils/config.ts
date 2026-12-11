import dotenv from 'dotenv';

/**
 * Environment configuration, read in one place.
 *
 * Never scatter process.env across tests: one module means one place to look
 * when CI behaves differently from your laptop.
 *
 * ─── WHY dotenv.config() LIVES HERE AND NOT IN playwright.config.ts ───────
 * It used to sit in playwright.config.ts, above the config object. But ES
 * imports are HOISTED: every imported module is fully evaluated before the
 * first statement of the importing file runs. So the moment
 * playwright.config.ts imports this module, THIS FILE reads process.env before
 * that dotenv.config() call has happened — BASE_URL from .env would be
 * invisible and the fallback would silently win. The bug is invisible too,
 * because the fallback happens to be the right value today.
 *
 * Rule: whoever owns the env reads owns the loading. Delete the dotenv import
 * and call from playwright.config.ts when you paste this in.
 */
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** The environments this suite knows how to run against. */
export type EnvName = 'local' | 'ci';

interface EnvSettings {
  baseURL: string;
  retries: number;
  workers: number | undefined;
}

/**
 * Per-environment defaults.
 *
 * ─── WHY INDEXING THIS IS SAFE UNDER noUncheckedIndexedAccess ─────────────
 * tsconfig has `noUncheckedIndexedAccess: true`, which normally makes every
 * indexed read `T | undefined`. It does NOT apply here: that flag targets index
 * SIGNATURES (`{ [k: string]: T }`), and `Record<EnvName, EnvSettings>` is a
 * mapped type over a finite union — it compiles to concrete `local` and `ci`
 * properties. So `ENVIRONMENTS[name]` where `name: EnvName` is `EnvSettings`,
 * not `EnvSettings | undefined`. Worth knowing the difference; it's the sort of
 * thing that looks like a compiler bug when you hit it from the other side.
 */
const ENVIRONMENTS: Record<EnvName, EnvSettings> = {
  /* Laptop: fail fast, use every core, no retries hiding anything. */
  local: {
    baseURL: 'http://localhost:3000',
    retries: 0,
    workers: undefined,
  },
  /* CI (W6 onwards): retries absorb infrastructure noise, one worker keeps
     timings stable and comparable run to run. baseURL stays localhost because
     the workflow will run Gitea as a service on the runner itself. */
  ci: {
    baseURL: 'http://localhost:3000',
    retries: 2,
    workers: 1,
  },
};

/**
 * A type guard, not a cast.
 *
 * `process.env.TEST_ENV as EnvName` would compile happily and then hand you
 * `undefined` at runtime for a typo like TEST_ENV=stagin — and the suite would
 * crash somewhere far from the cause. This fails at startup, with the typo in
 * the message and the valid values listed.
 */
function toEnvName(raw: string): EnvName {
  if (raw === 'local' || raw === 'ci') return raw;
  throw new Error(
    `Unknown TEST_ENV "${raw}". Expected one of: ${Object.keys(ENVIRONMENTS).join(', ')}`,
  );
}

const name = toEnvName(process.env.TEST_ENV ?? (process.env.CI ? 'ci' : 'local'));
const settings = ENVIRONMENTS[name];

export const config = {
  /** 'local' | 'ci' — also used as the Playwright project name prefix. */
  name,

  /**
   * Three layers, each with a clear owner:
   *   ENVIRONMENTS  — the defaults for an environment. Committed. True for
   *                   anyone on a fresh clone, and for CI.
   *   .env          — THIS MACHINE's override. Gitignored.
   *   shell         — THIS RUN's override.
   *
   * dotenv does not overwrite a variable already set in the shell, so the
   * precedence falls out for free: shell > .env > ENVIRONMENTS. Note that your
   * .env currently sets BASE_URL, so it masks the table — which is correct
   * behaviour for a developer who has pointed their .env at a specific host.
   * Comment BASE_URL out of .env if you want the table to drive it.
   */
  baseURL: required('BASE_URL', settings.baseURL),

  retries: settings.retries,
  workers: settings.workers,

  /** The pre-seeded admin created by scripts/gitea.ps1 setup. */
  admin: {
    username: required('GITEA_ADMIN_USER', 'qaadmin'),
    // No fallback on purpose. A default here would be a committed credential,
    // and it would silently mask a missing .env instead of failing loudly.
    password: required('GITEA_ADMIN_PASSWORD'),
  },
} as const;

