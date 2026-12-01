# Release process — develop → staging, main → production

```
feature/xyz ──(e2e on your PC)──PR──▶ develop ──(auto)──▶ STAGING ──smoke──▶ ✓ deployed
develop ──PR──▶ main  ──(on the PR)──▶ e2e tests ON STAGING ──▶ ✓ staging/verified ──merge──▶ PRODUCTION ──smoke──▶ ✓  (✗ → automatic rollback)
hotfix/xyz (from main) ──"Deploy staging" by hand──▶ PR ──▶ main (same e2e gate) ──▶ PRODUCTION ──▶ PR main → develop (auto)
```

## The rules GitHub enforces

| Branch | How code gets in | Must be green before merging |
|---|---|---|
| `develop` | Pull request only (no direct push, no force-push, cannot be deleted) | **check** (type check, unit tests, Prisma schema, build) |
| `main` | Pull request **from `develop` or `hotfix/*` only**, also for admins | **check**, **promotion-guard**, **staging/verified** |

- **staging/verified** is set by *Verify staging* on the PR's head commit: it first checks that staging
  runs exactly that commit, then runs the full end-to-end suite against staging. So GitHub only lets you
  merge into `main` code that was really tested on staging.
- Merging into `develop` does **not** run end-to-end tests in GitHub (they run on your PC with
  `scripts/predeploy-check.ps1` before you merge). Staging is deployed and smoke-tested only.
- *Deploy production* checks it again (the merge commit's second parent must be verified), so even
  a manual run cannot ship untested code. Production only ever deploys `main`.
- Merge `develop → main` with **Create a merge commit**, never squash: squash gives main different commits
  than develop and every later release would conflict. Feature PRs into `develop` may be squashed.

## Workflows

| Workflow | Starts | What it does |
|---|---|---|
| **CI** | every PR into `develop` or `main`; reused by both deploys | `npm ci`, Prisma validate, `turbo run typecheck test build` |
| **Promotion guard** | every PR into `main` | fails unless the source branch is `develop` or `hotfix/*` |
| **Deploy staging** | push to `develop` (= merged PR); by hand for `hotfix/*` | CI · build + migrate + deploy staging · read-only smoke (no e2e) |
| **Verify staging** | every PR into `main` (and every new push to it) | waits until staging runs the PR's commit · Playwright e2e on staging · staging/verified → success/failure |
| **Deploy production** | push to `main` (= merged PR) | verified-on-staging check · CI · build + migrate + deploy production · read-only smoke · **automatic rollback if smoke fails** · PR `main → develop` if develop is behind |
| **Rollback** | by hand (Actions → Rollback) | previous release gets 100 % traffic, then smoke |

Releases never run in parallel per environment and are never cancelled halfway (a migration must
not be interrupted). A newer release waits for the running one.

## Scenarios

### 1. Normal feature
1. `git switch develop && git pull && git switch -c feature/booking-notes`
2. Work, commit, push, open **PR → develop**. CI runs on the PR. Merge when green (squash is fine).
3. *Deploy staging* runs by itself: staging is updated and smoke-tested (the end-to-end tests already ran on your PC).
4. Look at staging yourself if you like (`staging.eulimousine.com`, `app-staging.eulimousine.com`).

### 2. Release to production
1. Wait until *Deploy staging* for the latest `develop` commit is green, then open **PR develop → main**
   (title e.g. "Release 2026-11-25"). Checks: CI, promotion-guard, and *Verify staging* (end-to-end tests on
   staging → staging/verified). If you open the PR earlier, *Verify staging* waits for the deploy.
2. Merge with **Create a merge commit** → *Deploy production* runs.
3. When it ends green, production is live with exactly the code that passed on staging.

### 3. CI fails on a PR
The PR cannot be merged. Fix on the same branch and push; CI runs again.

### 4. End-to-end tests fail on staging
- staging/verified becomes ✗ → the PR `develop → main` cannot be merged. Production is untouched.
- Open the run → artifact **playwright-report-staging-…** (screenshots, video, trace of each failure).
- Fix with a new PR into `develop`. After it is deployed to staging, the release PR runs *Verify staging* again on the new commit.
- Flaky test? Re-run the failed jobs of *Verify staging* (Actions → the run → *Re-run failed jobs*).

### 5. Migration fails (staging or production)
The `eul-migrate` job fails → the deploy stops **before any service changes**; the old release keeps
running. Read the job log (Cloud Run → Jobs → eul-migrate → Logs), fix the migration in a new PR.
Never edit a migration that already ran on staging or production — add a new one.

### 6. Production smoke test fails right after a release
*Deploy production* automatically moves traffic back to the previous release and fails red.
Database changes stay (see *Migrations* below). Fix in `develop`, release again as in scenario 2.

### 7. Bug found in production later (not urgent)
Fix in `develop` (scenario 1), release (scenario 2).

### 8. Urgent hotfix (production is broken, develop contains unreleased work)
1. `git switch main && git pull && git switch -c hotfix/payment-timeout`
2. Fix, push, open **PR hotfix/payment-timeout → main** (promotion-guard allows `hotfix/*`).
3. Actions → **Deploy staging** → *Run workflow* → branch **hotfix/payment-timeout**.
   Staging now runs the hotfix. Then on the PR re-run *Verify staging*; when green, the PR shows staging/verified ✓.
4. Merge (merge commit) → *Deploy production* → live.
5. *Deploy production* opens **PR main → develop** automatically. Merge it (merge commit) so the fix is in
   the next release. If its CI did not start, close and reopen the PR. The next push to `develop`
   puts develop's code back on staging.

### 9. Something is wrong and you need the previous version NOW
Actions → **Rollback** → environment **production** → Run. Traffic goes to the previous release in
about a minute; the smoke test confirms. Then fix forward (scenario 7 or 8). The next normal release
moves traffic to the new version again automatically.

### 10. Change settings
- **Cloud Run settings** (memory, instances, env values in `deploy.sh` / `config.sh`): same path as
  code: PR → develop (staging gets it) → develop → main (production gets it).
- **Infrastructure** (database size, Redis, load balancer, alerts, budgets in `infrastructure/terraform`):
  PR → develop as usual (CI runs `terraform validate`), then in Cloud Shell
  `EUL_ENV=staging bash infrastructure/terraform/tf.sh plan`, check the plan, `… apply`;
  after the release to main, the same for `EUL_ENV=production`.

### 11. Change a secret (password, key)
Not through Git. Cloud Shell: `printf %s 'NEW' | gcloud secrets versions add <name> --data-file=-`
(project `eu-limo-staging` or `eu-limo`), then re-run the last deploy of that environment
(Actions → the last *Deploy* run → *Re-run all jobs*).

### 12. Staging is asleep (`staging-sleep.sh`)
A push to `develop` wakes it: the deploy starts the database and the worker before migrating.

### 13. Two merges into develop close together
The second *Deploy staging* waits for the first, then deploys and tests the newer commit. Each commit
gets its own staging/verified; a PR `develop → main` uses the newest one.

### 14. Someone opens a PR from a feature branch into main
promotion-guard fails: "Only 'develop' or 'hotfix/*' may be merged into main". Change the PR's base to `develop`.

## Migrations: why rollback never touches the database

Rollback switches the **code** back; the database keeps the newest schema. That is safe only if every
migration is **backwards-compatible** (CLAUDE.md §5 Database: expand → migrate → contract):
- Adding a table, a nullable column or an index: fine in one release.
- Renaming or removing a column: release 1 adds the new column and writes both; release 2 moves the
  reads; release 3 removes the old column. The previous release must always still work.
- If a migration itself is wrong in production: write a new corrective migration and release it
  (scenario 8). Restore from backup only as the last resort (point-in-time recovery, see
  `infrastructure/gcp/backup-restore-test.sh` for the clone command).

## One-time setup

1. GCP side for both projects: `infrastructure/README.md` (Terraform).
2. GitHub side (your PC, GitHub CLI): `.\scripts\github-setup.ps1` (repo `EU-Limousine/eul-platform`) —
   creates `develop`, makes it the default branch, sets the protections above, the environments and
   the staging test login (`E2E_ADMIN_EMAIL` variable + `E2E_ADMIN_PASSWORD` secret).
3. Add `GCP_PROJECT_ID`, `GCP_WIF_PROVIDER`, `GCP_DEPLOYER`, `TURNSTILE_SITE_KEY` to each environment
   (printed by `EUL_ENV=<env> bash infrastructure/terraform/tf.sh output`).
4. Delete the old `.github/workflows/deploy.yml` if it exists.
5. Optional: GitHub → Settings → Environments → production → *Required reviewers* for one extra
   click before each production release.
