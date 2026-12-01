# Test data strategy

**The rule:** every test creates the data it needs, and never reads data another
test made. That is what makes `fullyParallel: true` safe, and it is the first
thing an interviewer probes when you say the suite runs in parallel.

This file records where that rule is followed strictly, where it is deliberately
relaxed, and what would have to change for the relaxation to become a bug.

---

## 1 · What is unique per what

| Thing | Scope | Created by | Why |
|---|---|---|---|
| User account | **one per run** | `tests/setup/auth.setup.ts` | Registration is the expensive part. Paying it once and reusing the session is the whole point of the storage-state fixture. |
| Repository name | **one per test** | `newRepoName()` in `src/utils/test-data.ts` | Repos are *written*. Two tests creating `repo-1` would collide and the failure would depend on scheduling. |
| Anonymous-flow users | **one per test** | `newUser()` inside the spec | `signup.spec.ts` and `login.spec.ts` test account creation itself, so they cannot reuse an account. |

Uniqueness comes from `uniqueSuffix()` — `Date.now().toString(36)` plus a random
tail. Timestamp alone is not enough: parallel workers can enter the same
millisecond.

## 2 · Why the account is shared per run, and what keeps it safe

The account is shared; the resources under it are not. That split holds because
of one constraint:

> **Authenticated tests may read account state. They may not write it.**

Every authenticated test creates its own repos and asserts only on those. None
of them renames the user, changes a setting, or deletes anything.

What would break it:

- a test that edits the profile or a user setting another test asserts on
- a test asserting on a **count** — `expect(repoList).toHaveCount(2)` couples
  every repo-creating test together instantly. `settings.spec.ts` and
  `repository.spec.ts` both avoid this: they assert that *their* data is
  present, never that nothing else is.
- a test that signs out, which would invalidate the session the other workers
  are holding

If any of those is needed later, that test gets its own user — the fixture
already proves per-test registration is only ~0.9s.

## 3 · Why not shared fixtures-as-state

The tempting alternative: seed one fixed `qa_user_1` and have every test use it.
It was tried here, and it failed in the most instructive way.

`login.spec.ts` originally logged in as a hardcoded `EXISTING_USER` — an account
created by hand on one laptop. **The test passed. Nothing in the repo created the
account.** So a fresh clone, a wiped database, or any CI container would have
failed it — and the failure would have read as *"the login form is broken"*
rather than *"the data is missing"*. A test that lies about why it failed is
worse than no test.

Three costs, in the order they bite:

1. **It only passes where the data happens to exist.** Not reproducible, so not
   CI-ready — and CI is Week 6.
2. **It can't run twice without cleanup.** Anything that creates data under a
   fixed account accumulates until an assertion trips over the leftovers.
3. **Failures move when `--workers` changes.** Order-dependence through shared
   state is the hardest class of flake to diagnose, because the test that fails
   is not the test that caused it.

The fix was five lines: `login.spec.ts` now registers its own user, clears
cookies, and logs in through the form. Self-sufficient, and it still covers the
login path.

Shared-per-run (§1) is not the same thing as shared-as-state. The difference is
that the run-scoped account is **created by committed code, inside the run** —
so it exists wherever the suite runs, and it never outlives the run that made it.

## 4 · Cleanup: what happens, and what doesn't

**Nothing is cleaned up.** Stated plainly because the alternative — implying
there is teardown — is worse than the gap itself.

Measured today against the local instance: **85 user accounts and 50+
repositories** have accumulated from test runs.

Why that is acceptable *for now*:

- The AUT is a disposable local Gitea on SQLite. No shared environment, no other
  consumers, no cost to the rows existing.
- `scripts/gitea.ps1 reset` wipes the data directory outright, which is cheaper
  and more reliable than per-test teardown that can itself fail and leave the
  database in a worse state than no teardown at all.
- Teardown is not free: an `afterEach` that deletes a repo doubles the API calls
  in the test and gives every test a second way to fail.

**The triggers for changing this** — any one of them, and cleanup stops being
optional:

1. The suite points at a **shared** environment (staging). Then accumulating
   junk is somebody else's problem, which makes it a real one.
2. A test needs to assert on a **count or a list length**. Leftovers break it.
3. Profile-page assertions start paginating. Gitea's repo list paginates, so a
   `?tab=repositories` assertion will eventually stop finding a repo that is
   genuinely there. This is the one most likely to bite first.
4. Run time degrades measurably as the database grows.

Known gap: `reset` has no npm alias, so the documented cleanup path is less
discoverable than the commands around it. See §7.

## 5 · Secrets

| | |
|---|---|
| `.env` | gitignored. The real values. |
| `.env.example` | committed. A template — the code never reads it. Documents which variables exist, including `TEST_ENV`. |
| `.auth/` | **gitignored.** `storage-state.json` holds a live Gitea session cookie. Anyone with that file is signed in as the run's user. |

`.auth/` was ignored *before* the setup project was written, deliberately — the
first run of `auth.setup.ts` creates a live credential on disk, and the window
between "file exists" and "file is ignored" is where it gets committed.

## 6 · Storage-state timings

Measured on Gitea 28.3.0, local, **serial (`--workers=1`)** so the numbers are
comparable. Identical command before and after:

```
npx playwright test tests/smoke/repository.spec.ts --repeat-each=3 --workers=1
```

| | Before (inline registration) | After (storage-state fixture) |
|---|---|---|
| `create a repository and see it listed` | 2.8 / 2.8 / 2.7s | 1.8 / 2.0 / 1.9s |
| median | 2.8s | **1.9s** |
| one-time `setup` project | — | 2.3s |

- **Saving: ~0.9s per authenticated test (32%).** Not 2.8s — that was the whole
  test, of which registration was only part.
- **Break-even: 3 authenticated tests** (2.3s ÷ 0.9s). The suite has exactly 3,
  so it is just past the crossover. Every authenticated test added from here is
  0.9s cheaper than it would have been.
- Full-suite wall clock went **up**, 11.6s → 15.8s, because the suite grew from
  6 tests to 8. Recorded so nobody later reads it as a regression.
- **The saving is serial.** In CI (`workers: 1`) it comes straight off the clock.
  Locally on 4 workers the 2.3s setup sits on the critical path while the
  per-test savings parallelise away.

The number that actually matters is not the seconds. An authenticated test went
from needing a registration block to needing one destructure:

```ts
test('...', async ({ authenticatedPage: page, authUser: user }) => {
```

`settings.spec.ts` runs in **494ms** because of it. Before the fixture, its floor
was the cost of registering a user. Cheap authenticated tests get written;
expensive ones get skipped.

## 7 · Open items

- [ ] Add `"gitea:reset"` to package.json scripts — the cleanup path exists in
      `scripts/gitea.ps1` but has no alias, so it is effectively undocumented.
- [ ] `.env.example` commits the real `GITEA_ADMIN_PASSWORD`. Local throwaway, so
      harmless, but a template should hold a placeholder.
- [ ] Revisit cleanup when any §4 trigger fires. Most likely first: pagination.
