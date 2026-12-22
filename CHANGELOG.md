# Changelog

## Unreleased

### iPhone Duo

- **Closed (466x678).** The clock and camera take a strip down the side, so the tab bar stands up inside it and the bottom of the screen goes back to content. Every screen and overlay now respects the left and right safe areas. On short screens Discard sits beside Complete.
- **Open, landscape (951x669).** Two pages with the gutter on the crease: week | sessions, phase | plan, read | conversation, sets | rest clock and session map. Sheets open as the right-hand page. The same two pages replace the half-empty desktop layouts of Train, Program, Recap, History, You and Goals.
- **Open, portrait (669x951).** One wider column. The interval timer keeps the dial above the crease and the controls below, so it works half-folded on a bench.
- **Workout rail** (Duo and desktop): stays put while the sets scroll, and gains -30/+30 and a tap-to-jump session list.
- Folding mid-set keeps what you typed.
- **iOS:** adopts the scene lifecycle. Full screen on Duo needs the iOS 27.1 SDK: releases now build on the `xcode-27` runner, and `ios-smoke.yml` launches the app in the Duo simulator when `ios/` changes.

### Passive progress: every set is evidence, tests are confirmations (tracks_v1)

Plan and reasoning: [`docs/passive-progress-plan.md`](docs/passive-progress-plan.md). Behind `athlete.flags.tracks_v1`, like the rest of goals. No schema change.

- **Strength estimates off the RPE chart.** `e1rm` goals read the RTS reps × RPE chart (`liftModel.e1rmFromSet`) instead of Epley. Sets under RPE 7, over 10 reps, or with a missed rep say nothing and aren't read; a set with no RPE is a floor. Every usable session writes (no more hold-or-beat for rolling kinds), so working sets at RPE 8 keep a goal current without a test day. A low-readiness day (check-in 4 or under) that lands under the goal doesn't move it.
- **Evidence tiers.** Each session reading is tested (a single @9+, a jump, a measured hold), strong (two heavy sets of 1–3 @8+ within 2%), estimate, or inferred. The tier rides in the measurement's note (`Bench Press — 285×3 @8 · estimate`), readable and parsed back (`engine/evidence.ts`).
- **Capacity, not latest.** A rolling goal's current is a recency- (half-life 21 days) and tier-weighted read of the last 6 weeks, with a range that widens for weaker evidence and for every week without any (`engine/capacity.ts`). Goal pages show Tested / Estimated / Inferred / Stale and the range; measurements show the set behind each one.
- **Tests only with a reason.** Needs a test now says why: no evidence yet, no usable sets in 4 weeks (stale), or a manual measurement whose cadence lapsed. Cadence no longer applies to goals sessions feed. New status **To confirm**: an estimate is at the target; Zeroed needs a tested or strong reading. `goalRead` is the one read the app and the Worker share.
- **New goal kinds.** `relative_e1rm` (÷ session bodyweight; pull-ups and dips add it), `reps_to_failure` (8 @8 is 10), `output` (mean cal / m / W per round), `fade` (last round ÷ first), `success_rate` (makes ÷ attempts, 10+). Sets carry optional `output`, `output_unit`, `avg_hr`, `attempts`, `makes`; interval blocks get an output row per round, and a set row grows a makes/attempts or output line when a goal on that exercise reads it.
- **Lift families and weak links.** Code-owned ratio priors between related lifts (`engine/liftFamilies.ts`: DB bench ≈ 0.40 of bench per hand, front squat ≈ 0.83 of back squat, …). An e1rm goal whose lift isn't in a session moves from a related one as an inferred reading. After 6 paired weeks the athlete's own ratio (shrunk toward the prior) replaces it. `engine/weakLinks.ts` flags pairs that drifted off the athlete's own ratio (or off the prior before there's history) and L/R goals more than 10% apart, with what it usually means. Goals shows the biggest one.
- **Cross-domain signals.** `engine/signals.ts` reads interference (conditioning load up 30%+ while the main lifts go flat), fatigue (low-readiness days running under), transfer (squat up, jump flat) and engine (fade improving or worsening), as hypotheses. Nothing changes a status or a load from them.
- **Claude.** `get_goals` / `get_goal_history` / `get_goal_brief` return `capacity`, `test_reason` and the new `confirm` display; the brief adds `weak_links`, `signals` and latest `lifts`, and says to put confirming sets and mobility checks inside existing sessions as proposals. `log_goal_measurement` recomputes current from all measurements. The finish screen's goal beat reads What today told us, tagged Estimate / Inferred / Confirm it / Zeroed.

**Deploy:** the frontend ships with the build; the Worker needs a deploy for the MCP changes. Nothing to migrate.

### One-time re-check of v1.1 persistent blocks under v1.2 (Round 3 PR B, section 11b), tracks_v1

An operator-run system job, not a Worker route: nothing in `/api/session-rx`, the MCP tool list, the app or any route changes, with the flag on or off. Only athletes with `tracks_v1` on are read or written. No schema change.

- **What it re-checks.** Per athlete, each region whose latest `region_status` row is an open block written by a check-in under methodology v1 / v1.1 (or with no version on record). v1.2-stamped blocks and re-blocks the athlete made by undoing a clinician clear are not touched.
- **The decision (pure, `decide()` in `worker/src/reevalV11Blocks.ts`).** Under 18 or no age on file: kept (v1.1 behaviour). Otherwise the report that set it and every report of that region since are judged by v1.2's own U7 call (`evaluateReport`): a red flag, > 5 twice within 14 days or a rating rising across 3 sessions keeps it persistent. Anything else is lifted: a new `region_status` row (`ok`) supersedes the block, plus one `change_log` row per lift (actor `system`, `job:reeval_v11_blocks`, methodology `v1.2`, before → after, U7). If the v1.2 temporary window (that day and the next logged session, ≤ 14 days) is still open, readiness derives the temporary block from the report as for any v1.2 block; otherwise the region is unblocked. Nothing is deleted or edited.
- **Undo.** The lift is a normal Changes-feed row: the athlete's undo makes the block persistent again (`apply_block_reeval` revert handler); redoing it is refused, like redoing a clinician clear. A coach without health access sees neither row's content (target `region`).
- **Idempotent.** Each athlete re-checked gets one `apply_block_reeval_run` marker row (counts only) and is skipped from then on. Each write in the batch re-checks in SQL that the block is still the open latest row, the flag is on, the age inputs and pain reports haven't moved since the plan, and no marker exists; an advisory lock serializes concurrent runs.
- **Runner.** `scripts/reeval-v11-blocks.mjs`: reads `DATABASE_URL` (never printed), talks to Neon's HTTP SQL endpoint (`POST https://<host>/sql`, batch = one ReadCommitted transaction), dry run by default, `--apply` writes everything in one batch. Output is counts by region and totals only.
- **Weekly review.** `blockedDuring` ends a block where a later status row superseded it (only this job writes one over an open block).
- **Checks.** `worker/src/reevalV11Blocks.check.ts` (every criterion kept vs lifted, minors / unknown age never lifted, idempotency, mid-batch failure writes nothing, drift between plan and apply, revert re-persists, output has no health detail, A/B isolation, flag-off athletes untouched, the HTTP request shapes); `reverts.check.ts` covers both new types. Synthetic data only.

**Deploy:** after the Worker with this change is live, run `worker/schema/ops/confirm-adult.sql` first (a known adult with no age on file is otherwise "unknown" and keeps every block), then `node scripts/reeval-v11-blocks.mjs` (dry run), read the counts, then `--apply` once. **Rollback:** per block, the athlete's undo of its change_log row re-persists it. Per athlete, turning `tracks_v1` off turns readiness off entirely (no block of any kind applies, as before). Redeploying the previous Worker is safe (it reads the superseding `ok` row as the region's status, as this one does) but has no undo handler for the new rows, so per-block undo needs this Worker. Nothing to drop: no schema change.

### Composed blocks write the week's exercises (Round 2 item 6, G6 follow-up), coach_v1

Behind `athlete.flags.coach_v1` (which only counts with `tracks_v1`), still off for everyone. With it off the MCP tool list, every tool, `/api/session-rx`, the app and every route are exactly as before.

- **The block's week becomes sessions.** `worker/src/coach/blockProgram.ts` (pure, deterministic) turns the composer's week layout into one routine per training day: lifts (the priority goal's lift on the priority track, the rest on Other lifts at maintenance; ~1/3 volume at maintenance, U2), power (jumps sized to the block's contact budget, then acceleration starts, U8/U14), aerobic (bike unless the block runs), repeat sprints as a bike interval block (HIIT, U9), and the block's prehab items (already capped per session). Sets, reps and RPE targets come from the engine; no load is written, so `/api/session-rx` computes it from the block's tracks and rules (#49).
- **One preview, one approval.** `preview_composed_block` shows the concrete program diff and runs the G5 validators on it as an explicit `rewrite=true` (U13 doesn't apply to a composed block, and the preview says so); a red flag (U7) still refuses it. The athlete's single approval covers the whole block; `apply_composed_block` writes everything in one transaction with one change_log row (methodology + module versions, `diff.program_phase` with the generator version). A preview whose live program moved since is refused.
- **Never overwrites the live program.** The sessions go into a new queued block (a `pending` phase from the block's start, promoted by the app as any queued block is); the live block keeps running and ends the day before. A re-compose before the start skips (keeps) the previous block's queued phase; anything else queued refuses the apply. `athlete.training_max_overrides` is never touched.
- **Red flags, minors, prehab.** No written exercise loads a blocked region (it is listed as held; a coach without the health toggle sees a count, not the region). Under 18: no target RPE above the minors' cap, contacts within the minors' ceiling (tightened caps tighten the sessions). Prehab only from the capped list.
- **Revert.** Undoing the block (Changes feed) skips its queued phase (kept, routines stay as history), puts the live block's end date back and re-queues the phase it replaced; once the block has started, the previous block is live again.
- **App.** The block preview the athlete approves lists the sessions and any held work.
- **Schema (additive).** `composed_block.phase_id` (nullable, no FK). Before it exists blocks apply exactly as before (no sessions) and the preview says why.
- **Checks.** `worker/src/composedBlockProgram.check.ts`. Synthetic data only.

**Deploy:** hand-apply `worker/schema/composed-block-program.sql` on Neon (`supabase/migrations/20261104000012_composed_block_program.sql` on Supabase) after `coach-v1.sql` and `change-tombstone.sql`. Rollback is in the SQL header.

### Validator-warning UI and weekly-review UI (Round 2 item 5, G5 / G8), tracks_v1

Behind `athlete.flags.tracks_v1`; with it off the app renders exactly as before, a parked proposal's diff has no `warnings` key, and `/api/session-override`, `/api/change-log` and `/api/weekly-review` answer 404. No schema change.

- **Warnings where the athlete approves.** A coach's parked proposal (program edit or week-only override) keeps the preview's U8–U10 warnings in its diff (`diff.warnings`); ProposalCard shows each with its rule, the session/exercise it is about and the plain message. A refused override preview (U13, red flag) returns the structured refusal alongside its text, and so does an Undo refused for putting work back on a blocked region; the Changes feed shows it as a refusal rather than prose. The athlete sees the region; coaches see nothing new (a red-flag change is never parked, and a coach without health access still gets the generic refusal).
- **Weekly review under Program.** A "Weekly review" section (this week / last week) reads `GET /api/weekly-review?week=`: the progress / hold / deload call with its why and rule refs, compliance against the 80% target, each priority lift's e1RM trend with how each estimate was made (RPE chart or Epley), maintenance held, pain against the cap, check-in averages and session load. Loading, empty-week and error states.
- **Checks.** `worker/src/warningsReview.check.ts`, `src/lib/previewWarnings.check.ts`, `src/lib/weeklyReview.check.ts`. Synthetic data only.

**Rollback:** turn `tracks_v1` off. Warnings stored in a proposal's diff are ignored by every reader (the app reads them only with the flag on; undo ignores the key).

### Offline session-RPE queue + rating last night's session after midnight (Round 2 item 4, G9 follow-up), tracks_v1

Behind `athlete.flags.tracks_v1`; with it off the app queues nothing, `/api/session-rpe` answers 404, and `/api/session-rx`, the MCP tool list and every tool are exactly as before.

- **Queue.** The finish's CR-10 tap is written to the device first (`src/lib/sessionRpeQueue.ts`, localStorage like the workout outbox) and then sent; one that can't be sent waits and is retried on launch, reconnect and resume. Accepted (incl. "Already logged") and definitive refusals (refused, 400, 404) leave the queue; no answer, 5xx, 401 and "not set up yet" keep it. A newer tap for the same session and date replaces one still waiting. Today shows "Session effort saved on this device, will sync" while one waits.
- **Idempotent.** Each tap carries a `client_id` and `tapped_at`. A retry of a tap already applied is "Already logged" (no second write or change_log row); a queued tap older than the row's latest is acknowledged, not applied. One row per session per day and update semantics are unchanged.
- **After midnight.** A session dated D can be rated until 04:00 athlete-local on D+1. A queued tap is judged at its own `tapped_at`, trusted only between now − 48 h and now + 5 min, so it can't backdate a rating beyond its date's window.
- **Schema (additive).** `session_rpe.client_id`, `session_rpe.tapped_at` (nullable) and a partial unique index. Before they exist the 04:00 grace works on the server's clock and tap times are ignored.

**Deploy:** hand-apply `worker/schema/session-rpe-queue.sql` on Neon (`supabase/migrations/20261104000011_session_rpe_queue.sql` on Supabase) after `session-rpe.sql` and before deploying this Worker for anyone with `tracks_v1` on. Rollback is in the SQL header.

### Every change type revertible (Round 2 item 3, spec section 6), tracks_v1

Behind `athlete.flags.tracks_v1`; with it off the MCP tool list, every tool, `/api/session-rx` and every read are exactly as before, and `/api/change-log` answers 404.

- **One handler per change type.** `worker/src/reverts.ts` has a revert handler for each of the 29 change_log types the Worker writes (28, plus `revert_change` itself), and `reverts.check.ts` scans the code and fails if one is written without one. A revert is still one logged `revert_change` row (`revert_of` → the row, which gains `reverted_by`), with the athlete's tap as its approval, in one transaction.
- **What reverting means, per kind.** Edits are put back when the target still looks exactly like the change left it: program edits (incl. the in-app editor, now recorded with before/after sessions), proposals, assignments, tracks, rules, goals, block details, training max, methodology overrides, activities, coach role / health toggle. Rows a change created are **retired**, never deleted: a track, a goal, an autoreg rule; an added session comes out of the week (kept), a queued next-week block is skipped and this week's end date put back. Logging is **voided** with a tombstone (append-only tables stay append-only): check-ins and their pain scores, session RPE (a second tap goes back to the first), goal measurements (the goal's numbers go back), notes. A cleared block or red flag is **re-blocked**. Reverting a revert **redoes** it through the same guards.
- **Never reverted, by definition:** revoking a coach (access is never given back by an undo; invite again) and the system's voided preview. Redoing a clinician clear is refused, and so is redoing a composed block (re-compose instead, on the current methodology).
- **Safety.** No revert loosens an under-18 rule (all methodology guards run as the athlete), lifts a red flag, or unblocks a region; voiding a check-in keeps the block it set; a minor's birth date is never undone.
- **Conflicts.** A later change, not since undone, to the same target shows in the revert preview and blocks it ("undo that first"). The athlete's feed previews before applying (`{ action: 'preview_revert' }`), and the tap applies exactly that preview (`{ action: 'revert', preview_id }`) or asks to preview again. A coach without the health toggle can't preview reverting a health row.
- **Feed.** Revert shows on every row that has one: Undo, or Redo on an undo row (`revert_action`). The athlete's own previews don't show as coach suggestions.
- **Schema (additive).** `change_tombstone` (one row per voided or retired row; lifted once on redo). Readers skip a live tombstone only with the flag on, so rollback reads every row as before.

**Deploy:** hand-apply `worker/schema/change-tombstone.sql` on Neon (`supabase/migrations/20261104000010_change_tombstone.sql` on Supabase) after `coach-roles.sql` and before deploying this Worker for anyone with `tracks_v1` on. Rollback is in the SQL header.

### Activity modules + composer (G6), intake + server-side app coach (G7), coach_v1

Behind a new per-athlete flag `athlete.flags.coach_v1`, which only counts together with `tracks_v1`. With it off the MCP tool list, every tool, `/api/session-rx`, the Coach screen's chat and every route are exactly as after G9, and `/api/coach` answers 404. No script or migration turns it on.

- **Activity modules (config).** `worker/src/coach/modules.ts` (`modules-v1`): court, endurance, field, strength and general fitness, each with its demands, weak-link screens, default prehab and how one session counts as load. All editable defaults; running 80/20 and ≤10%/wk, and soccer Nordics/Copenhagen are marked standard-practice (D6).
- **Composer (pure, deterministic).** `worker/src/coach/composer.ts`: merges demands weighted by sessions/week and season; priority goals become priority tracks, max 2 (U2), the rest maintenance or minimum dose; activities (planned, or logged when more) count toward conditioning, contacts (U14) and interference (U9) first; prehab and screens deduped, ordered by injury history then pain, capped at 15 min; week layout keeps session order (U8) and the day-before rule (U9); deload week then retest week (U11, U12). Conflicts (endurance vs strength priority, more than 2 priorities, work that doesn't fit the days and minutes) are trade-offs the athlete picks; every goal in is a goal out with its role. Red-flagged regions are never loaded. Under 18: no RPE above 8, lower contacts, no max tests. The section 4 worked example is a check.
- **Data.** `activity` (module, sessions/week, in/off season, days, active; never deleted), `composed_block` (the approved block of record with methodology + module versions and what it was composed from; append-only except superseded), `coach_intake` (answers as submitted; append-only), `athlete_goal.weight` / `.quality`.
- **MCP (coach_v1).** `get_activities` (with re-compose due: block boundary, or an activity or goal changed), `preview_activity_change` / `apply_activity_change`, `preview_composed_block` / `apply_composed_block`. Applies need confirm=true, a preview under 24 h whose recomputed diff still matches, and the athlete's approval (G10); each is one change_log row. Applying an activity change returns a re-composed block preview. A coach without the health toggle sees held work without the region (D3).
- **Intake (app).** Coach → Build your block: goals 1–3, activities, schedule, training age, injuries and pain, screens, recovery. A red flag (or pain above 5/10) stops it with the section 8 refer-out and blocks the region; pain and recovery are logged as a check-in. Under 18 needs a parent or guardian's consent; the birth date is recorded once and never changed by intake. Output is one composed block preview by the app coach; the athlete picks any trade-offs and approves; screen baselines are logged with `log_goal_measurement`.
- **App coach (server-side, D4).** `app_coach` runs only through `executeZeroedTool`: reads (logged as coach reads), `preview_*` and logging tools; never `apply_*`, a gated write, `confirm=true` or `approval_ref` (refused at its boundary and again by the G10 gate). System prompt per section 7 with section 8 verbatim; supplement/medication advice, calorie/macro numbers and any nutrition advice to minors are replaced before the reply is stored. Escalates to a human on a red flag, disagreeing twice, or an unresolved rule conflict. Chat lives in `coach_message` (kind `chat`); a "yes" to a preview is the athlete's chat approval (`msg:<id>`, newer than the preview, applies once). Uses the existing OpenAI integration (`OPENAI_API_KEY`); no new provider or env var.

**Deploy:** hand-apply `worker/schema/coach-v1.sql` on Neon (`supabase/migrations/20261104000008_coach_v1.sql` on Supabase) after `session-rpe.sql` and before turning `coach_v1` on for anyone. Rollback is in the SQL header.

### Session RPE (G9), Workout screen starts today's override (G1 follow-up), tracks_v1

Behind `athlete.flags.tracks_v1`; with it off the Workout screen, `/api/session-rx`, the MCP tool list, every tool and the weekly review are exactly as before, and `/api/session-rpe` answers 404.

- **One CR-10 tap after the session.** The finish sheet shows the existing 0–10 effort tap (standard CR-10 labels). The rating goes to a new `session_rpe` table (athlete, date, session, optional workout, rating, duration_min), never into set RPE: `workout.rpe` stays the set-RPE mean and arc_load_v1's `workout.session_rpe` is not touched. One row per session per day; a second tap the same day updates it. Athlete only, on the day only; whole numbers 0–10, minutes 1–600. Each tap is one `log_session_rpe` change_log row under `standing:logging` with before → after. An edit of today's session shows the logged rating.
- **MCP `get_session_rpe(since, until?)`.** Rating, label, minutes, load (rating × minutes) and, beside it for comparison, the set-RPE mean of the same workout. A logged coach read; refused for a coach without the health-data toggle, whose `get_change_log` also redacts these rows.
- **Weekly review.** `session_load`: sessions rated, load this week (AU), the mean weekly load of the 4 weeks before and the ratio. Additive: the progress / hold / deload call doesn't use it. Null for a coach without health data.
- **Workout screen starts today's override.** Starting a session asks `/api/session-rx` with today's local date; when a week-only override applies, its list is the session trained and the header shows "This week only". Re-prescribes after that send the list without a date, so the ops never apply twice. Not on edits or when logging into another week.

**Deploy:** hand-apply `worker/schema/session-rpe.sql` on Neon (`supabase/migrations/20261104000007_session_rpe.sql` on Supabase) after `readiness.sql` and before deploying this Worker for anyone with `tracks_v1` on. Rollback is in the SQL header.

### Readiness + pain check-in (G4), weekly review (G8), coach-read logging, tracks_v1

Behind `athlete.flags.tracks_v1`; with it off `/api/session-rx`, the MCP tool list and every tool are byte-for-byte as before, no check-in card shows, no read is logged, and `/api/readiness` + `/api/weekly-review` answer 404.

- **Daily check-in (manual only).** New append-only `checkin` (sleep h, stress 1–5, soreness 1–5) and `pain_report` (region, 0–10, section 8 red flags). The athlete logs them from a small card on Today; each submission is one `log_checkin` change_log row under `standing:logging`.
- **U6 in the engine.** Flags: today's sleep < 6 h, stress ≥ 4, soreness ≥ 4, plus one more for each 3-day streak (sleep < 6 h 3+ nights, stress/soreness ≥ 4 3+ days). One flag trims accessories a set; two or more also pull HIIT and plyos (cut order HIIT, then accessories). The main lift is never touched. Thresholds come from the athlete's methodology (G3).
- **U7 in the engine.** ≤ cap (3) proceeds; 4–5 drops impact and takes 10% off loaded work for that region; > 5, worse than yesterday (above the cap) or any red flag sets the region `blocked` in `region_status`: nothing loads it, a refer-out notice is returned, and it stays blocked until the athlete marks it cleared by a clinician (athlete only, logged with their tap; no coach, app_coach included, can clear it). Red flags win over a raised cap; a raised cap counts only for an adult and only if the region settled the day before. Region mapping is the G5 classify table; an exercise it can't place, on a day with a blocked region, is flagged rather than silently loaded. Previews refuse loading a blocked region.
- **Structured explanation.** With a check-in, pain report or open block for the date, each prescription carries `readiness` and `adjustments` (`skip` / `trim_sets` / `reduce_load` / `check_region`, each with a reason and `rule_refs`), the response carries `readiness`, and the version strings change so the app refetches. With none, the output is the G3 output exactly.
- **Health data (D3).** `mcp_token.share_health`, default on. The athlete switches it per coach under Profile → Coach access (logged). Off: `get_checkins` / `get_region_status` refuse, `get_weekly_review` omits pain and check-ins, and check-in rows in `get_change_log` are redacted for that coach.
- **Weekly review (U15).** `get_weekly_review(week?)` and `GET /api/weekly-review?week=`: compliance (planned vs logged, target 80%), priority-lift e1RM trend, maintenance held (U12), pain trend, check-in averages, and progress / hold / deload with `rule_refs` and one line of why. Read-only.
- **Coach reads are logged.** Every MCP `get_*` / `list_*` / `search_*` call and every app_coach read appends a `coach_read_log` row (actor, tool, scope) before it runs, and refuses if it can't. The athlete's own reads are not logged. The athlete sees the list under Profile → Coach access.

**Deploy:** hand-apply `worker/schema/readiness.sql` on Neon (`supabase/migrations/20261104000006_readiness.sql` on Supabase) after `methodology.sql` and BEFORE deploying this Worker for anyone with `tracks_v1` on (coach reads refuse until `coach_read_log` exists). Rollback is in the SQL header.

### Methodology as config (G3), preview validators (G5), proposal created_by (G10 follow-up), tracks_v1

Behind `athlete.flags.tracks_v1`; with it off `/api/session-rx`, previews, proposals and the MCP tool list are byte-for-byte as before, and no new column or table is read or written.

- **One global, versioned ruleset.** `worker/src/methodology/v1.ts` holds U1–U15, the under-18 rules and the 24 h preview expiry as data, version `v1`. Where the engine already had the number (TM 90%, +2.5%/+5% pushes, deload 65% TM @ RPE ≤ 6, 24 h, 30% small-edit cap) the default equals it; the lift model now takes these as optional params and is identical without them. U4 records `e1rm_source: rpe_chart` (what the engine does) rather than Epley.
- **Per-athlete overrides.** New append-only `methodology_override` (athlete, optional track, path, JSONB value, who, approval, preview, change_log row; superseded once). Effective params = global → athlete → track → under-18 clamp. Paths are a closed, typed, range-checked schema. Under-18 rules only tighten; for a minor nothing loosens; the universal pain cap stays ≤ 3/10; the raised cap (≤ 5/10 if settled next morning) is a per-region opt-in that needs a date of birth showing 18+ and is refused on a red-flagged region; a red flag can be set by a coach and cleared only by the athlete; red flags block loading.
- **MCP (flag on).** `get_methodology`, `preview_methodology_override`, `apply_methodology_override` (confirm + preview < 24 h with unchanged diff + the athlete's approval, logged in change_log with `rule_refs`). `preview_session_override` takes `rule_refs` and `rewrite`; `preview_program_edits` takes `rewrite`.
- **Every prescription records its methodology.** Flag on, `/api/session-rx` adds `methodology_version` (`v1`, or `v1+<hash>` with overrides or the under-18 rules) to the response and each prescription, runs the lift model on the resolved params, caps RPE at 8 under 18, and skips exercises that load a red-flagged region. With defaults the numbers and version strings are unchanged. `change_log.methodology_version` is filled on every row.
- **Preview validators.** Program-edit, week-only override and proposal previews return `warnings: [{ rule, message, target }]` for U8 session order, U9 interference (HIIT count, HIIT the day before heavy legs) and U10 supersets (two heavy compounds, press + triceps, anything + plyo, grip + deadlift, top sets ≥ RPE 9, main-lift rest). Only new violations are reported; unknown exercises never warn. U13 (> 30% of the week's exercises changed without `rewrite=true`; one exercise is always surgical) and red flags fail the preview.
- **created_by on proposals.** New proposals record `mcp:<token id>` / `app_coach`; approvals of them name that coach. Revoking a coach now also marks its pending proposals stale (`voided_at`) and voids their unconsumed approvals, logged on the `revoke_coach` row. Older rows (NULL) are left alone.

**Deploy:** hand-apply `worker/schema/methodology.sql` on Neon (`supabase/migrations/20261104000005_methodology.sql` on Supabase) after `approval.sql` and BEFORE deploying this Worker for anyone with `tracks_v1` on. Rollback is in the SQL header: drop the flag per athlete (instant), or redeploy the previous Worker; the table and columns can be dropped afterwards.

### Coach chat: a real mobile chat interface

No flag, no backend change. Details in `docs/mobile-ux-audit.md` ("The Coach chat (second pass)").

- **The conversation owns the screen.** A pending proposal used to take ~1,100px above the thread and leave the chat a 72px sliver (4px with a multi-line draft, composer under the nav). Now: fixed one-line header, one scrolling thread, docked composer; what's waiting on you is a one-line banner that opens the diff in a sheet. Opening "The read" had no way out (the close CSS keyed off a class the JSX never set); it now has a close bar.
- **Multi-line is first class.** The athlete's bubble keeps its line breaks; the coach's single newlines are kept; the textarea stays enabled (and focused) while a reply is pending, so the keyboard no longer drops on every send (also Workout, Program edit, one-off sheet).
- **Replies render like a reply.** New tested parser (`lib/markdown.ts`): tables, fenced code, quotes, links, nested lists; long URLs/tokens wrap, code and tables scroll in their own box.
- **Proposed changes are rows, not a sentence:** what, where, numbers as chips, clamped cue/note, why; follows its reply; applying reports ✓/✗ per change. The proposal diff no longer truncates names ("Tempo …").
- **Scroll like a chat app:** a long reply lands on its first line, "Jump to latest" / "Review changes" when you've scrolled away, copy under each reply.
- **`coach_v1` panel too.** The server-side app coach (`AppCoachPanel`) sits on the same thread / docked-composer skeleton, so its chat scrolls inside the locked-height screen on a phone instead of being clipped, scrolls its own box rather than the page, and keeps the keyboard up while a reply is pending.
- **Notched phones:** the bottom nav is `68px + the home-indicator inset` (it was a flat 68px, which crushed the icons to 0px and left a 34px dead strip above it on Coach).

### Approval capture (G10, tracks_v1)

Behind `athlete.flags.tracks_v1`; with it off no `approval` row is written, the MCP tool list and schemas are exactly as before, Accept applies as before, and `/api/approvals` answers 404.

- **The athlete's yes is a row.** New append-only `approval` (id, athlete, created_at, `preview_id`, `preview_kind` program_edits | session_override | revert | proposal | change | app_editor, `diff_hash` = SHA-256 of the diff the athlete saw, `channel` tap | chat, `message_id`, the coach that asked, `consumed_at` + `consumed_by_change_id`, `voided_at`). A trigger allows only consuming it once or voiding it once; DELETE only with the athlete's account. `change_log` gains `approval_id`, so every row's `approval_ref` links to its approval.
- **Only the athlete creates one.** `POST /api/approvals { action: 'approve', preview_id }` (a tap) or `{ ..., message_id }` (a chat yes: the message must be the athlete's, written by them, not the coach, and newer than the preview). Coaches (MCP or `app_coach`) cannot create approvals; the generic data route can't write the table. `approval_ref` is now `tap:<approval id>` or `msg:<approval id>`.
- **Every apply resolves it.** G2 write tools, `apply_program_edits` (edits or `proposal_id`), proposal Accept, `apply_session_override` (apply and clear), undo and the in-app editor all check: same athlete, same preview, `diff_hash` equals the diff recomputed now, under 24 h, not consumed, not voided, its coach still has access. The write consumes it in the same transaction (in the same SQL statement for overrides) and names the `change_log` row. Single use. `standing:logging` still covers logging only. Free-form `msg:<id>` refs are refused.
- **Accept is approve + apply.** The proposal card's button reads Approve; the tap records an approval of exactly that proposal and the apply spends it. Undo and the athlete's own override apply mint their tap server-side the same way.
- **MCP.** `list_approvals(preview_id)` shows an outside coach the athlete's approvals of a preview it made, so it can apply with that ref. Preview footers and tool descriptions say so.
- **Revocation.** Revoking a coach voids its open previews and every unconsumed approval of them at once, and the `revoke_coach` change_log row names both.

**Deploy:** hand-apply `worker/schema/approval.sql` on Neon (`supabase/migrations/20261104000004_approval.sql` on Supabase) after `change-log.sql` and BEFORE deploying this Worker for anyone with `tracks_v1` on. Rollback is in the SQL header: drop the flag per athlete (instant), or redeploy the previous Worker; the table and column can be dropped afterwards.

### change_log, get_change_log, Changes feed and one-tap undo (G2, tracks_v1)

Behind `athlete.flags.tracks_v1`; with it off no `change_log` row is written, the MCP tool list and schemas are exactly as before, writes need no approval, `/api/change-log` answers 404 and Program has no Changes feed.

- **One accountable record.** New append-only `change_log` (spec section 6: actor, tool, target, before → after diff, rationale, `rule_refs`, `approval_ref`, `preview_id`, `expires_on`, `reverted_by`, `revert_of`). A trigger refuses every UPDATE except setting `reverted_by` once, and every DELETE except the athlete's own account deletion. `program_revision` and `session_override_log` are still written exactly as before; nothing historic is copied.
- **Every covered write logs one row, in the same transaction or statement:** `apply_program_edits`, proposal Accept (app or MCP), every track / rule / goal / target / block write, `set_training_max` over MCP, week-only override apply and clear (a move is one change), the in-app editor's `program_revision`, voided previews, and coach revocation. `rule_refs` come from `U1`–`U15` named in the rationale or passed as `rule_refs`.
- **Approval everywhere, not just overrides.** Logging (`log_goal_measurement`, `add_workout_note`) is `standing:logging`. Every other confirmed MCP write needs `approval_ref = msg:<id>` and the `preview_id` its preview returned (kept in `change_preview`, under 24 h old, diff — including the target's current state — unchanged); a proposal stands in for the preview and must be under 24 h old. `app_coach` can never approve. Flag-on write tools advertise `approval_ref`, `preview_id` and `rule_refs`.
- **Revocation.** Revoking a coach in the app voids its open previews (both kinds) at once and logs it, in the revoke's transaction.
- **MCP.** `get_change_log(since, target?, actor?, limit?, before?)`: athlete-scoped, newest first, paginated. `preview_revert_change(change_id)`: what an undo would restore, or why it can't; it writes nothing and marks the change as suggested in the athlete's feed. There is no coach-side apply.
- **Undo (athlete only).** `POST /api/change-log { action: 'revert', id }` or `POST /api/change-log/:id/revert`. Restores the target only if it still looks exactly as the change left it (otherwise "changed since"), writes a new row with `revert_of`, sets `reverted_by` on the original, and refuses a second undo. Supported: program edits and proposals applied this week (not ones that queued next week's block or added a session), track updates, progression rules (ended, not deleted), goal definition updates, the athlete target, block details, week-only overrides (voided, kept), and training maxes (only that lift, back to its prior value). Creating a track, goal or autoreg rule, logging, and clears are refused with the reason; nothing is ever deleted.
- **App.** Program → Changes: who (You / Claude or the coach's name / Coach / System), what, why with rule refs, when, an Undo with a confirm, and Undone state. Pull to refresh reloads it.

**Deploy:** hand-apply `worker/schema/change-log.sql` on Neon (`supabase/migrations/20261104000003_change_log.sql` on Supabase) BEFORE turning `tracks_v1` on for anyone, then deploy the Worker. Rollback is in the SQL header: drop the flag per athlete (instant; writes go back to today's path); the tables can be dropped afterwards.

### Week-only session overrides (G1, tracks_v1)

Behind `athlete.flags.tracks_v1`; with it off, `/api/session-rx`, the MCP tool list and the app are unchanged.

- **One date, not the template.** A `session_override` row changes ONE dated session: add, swap, drop or adjust an exercise, or move an exercise or the whole session to another day (a move is a `move_out` row on the source date and a `move_in` row on the target, sharing `pair_id`). Program, phase and routine rows are never written.
- **Engine applies it on that date only.** `POST /api/session-rx` with `date: YYYY-MM-DD` reads that date's active overrides into the session's exercise list before the engine prescribes it, and returns `prescription.override` (the day's list, a mark per changed index, drops and moves, labeled "This week only"). No `date`, no flag, or no override → the old response, byte for byte. An override never applies after `expires_on` (default: the Sunday ending the date's ISO week; at most date + 7). Expired and cleared rows stay for audit.
- **Propose-only writes.** New MCP tools (listed only with the flag): `preview_session_override`, `apply_session_override`, `list_session_overrides`, `preview_clear_session_override`. Preview stores a preview and writes no override. Apply needs `confirm=true`, a preview under 24 h old whose diff (including the resulting session that day) still matches, and `approval_ref`: an MCP coach passes `msg:<id>`, the athlete's own tap is `tap:<id>` minted by the Worker, and standing approval never covers it. `app_coach` can never supply `approval_ref`; it parks a `coach_proposal` (`kind = 'session_override'`) and the athlete's Accept applies it. A coach can't apply a preview parked for the athlete. Previews made by a revoked or expired coach token are void, and the void is logged.
- **Audit.** Every apply and clear writes `session_override_log`, shaped like the spec's `change_log` (actor, tool, target, diff, rationale, approval_ref, preview_id, expires_on) so G2 can lift it across.
- **App.** Train shows a "This week only" badge on an overridden session and, in its sheet, the day's list with a badge on each changed exercise; Program's session list shows the same badge. Proposal cards for overrides say "This week only."

**Deploy:** the Worker (`npm run cf:deploy`) and `worker/schema/session-override.sql` hand-applied on Neon (`supabase/migrations/20261104000002_session_override.sql` on Supabase). Until the tables exist, session-rx ignores overrides and the tools report them unavailable. Rollback is in the SQL header: drop the flag per athlete; the tables can be dropped afterwards.

### Goals at the center (tracks_v1)

Everything here is behind `athlete.flags.tracks_v1`; flag-off athletes see no change.

- **Status in the brand's colors.** Goals read Zeroed (confirmed), On course (text), Off course (signal), or Needs a test (pending), each with its own mark shape. Status comes from a forecast: least squares over the last three real measurement days (spanning at least a week), projected to the due date, so a stalled lift is off course weeks out instead of only inside 21 days. A goal tested on a cadence needs a test once the cadence lapses. MCP `get_goals` / `get_goal_history` return the same `display` and `forecast`.
- **Lanes by glyph.** Tracks draw their stored `icon` instead of a color that matched a status token.
- **Sets move goals.** `athlete_goal.source_metric` is a typed binding (`e1rm:`, `top_set:`, `reps:`, `distance:`, `time:`, `rounds:`, `test:`), inferred only when a goal's name matches an exercise exactly; `upsert_goal` validates the kind and that the goal's unit can be reached. Committing a session writes a `workout_log` measurement for each goal it held or beat (client_key `wl:{workout}:{goal}`), even when the outbox syncs before the flag loads; editing the session corrects or removes that measurement and recomputes current and best. Train lists the goals each session moves, the workout carries each exercise's goal and locks on a new best, and the finish screen adds Goals moved.
- **Goals is the home of the plan.** Four tabs (Train, Goals, Coach, You); Program is the block's detail under Goals. Goals opens on the athlete's sentence, the goal reticle, the goal that needs you, targets by lane, and the block as a road. Each goal has a page (`/app/goals/:goalId`) with a forecast chart, its lane, measurements, and coach moves. A new block copies named lanes forward and moves goals onto them.
- **Coach moves.** For athletes with the flag, confirmed MCP track, goal, and rule writes record a coach note pinned (`ref_id`) to what they touched, with the rationale.
- **Claude plans from goals.** New `get_goal_brief`. `preview_program_edits` with `propose=true` parks the preview as a proposal; the app shows it on Coach, on the goal it serves, and on the Goals card. Accept (`POST /api/proposals`) or `apply_program_edits(proposal_id)` claims the proposal, applies exactly the stored edits, refuses as stale if the program changed since, and releases it if nothing was written.

**Deploy:** the frontend ships with the build. Proposals need the Worker deployed (`npm run cf:deploy` or the deploy-cloudflare workflow) and `worker/schema/coach-proposal.sql` hand-applied on Neon (`supabase/migrations/20261104000001_coach_proposal.sql` on Supabase). Until both, the tools report proposals as unavailable and the app shows none; everything else works against the current Worker.

### Worker: written load and manual rules beat TM

- `get_lift_model` "This week" uses the session's written `load` (295 / 350). A `manual` progression rule never computes from TM. TM / chart math is the fallback only when no load is written and the rule is not manual. Deploy the Worker to pick this up on refresh — no iOS build required for the Coach / MCP path.

### Session preview: written load and planned order

- Track-grouped preview, active session, and logging defaults show a written `load` (295 / 350) instead of TM / lift-model math (335 / 400). Flag-off uses the same resolver.
- Track groups follow the first exercise of each track in session order. Interleaved tracks fall back to one list so Deadlift stays before Squat.

### tracks_v1 follow-up

- Goal status is recomputed on read. Higher is hit only at `current >= target` (and `<= target_range_hi` when that ceiling is set). Lower is hit only at `current <= target`. Pass is hit only on a pass. Postgres string numerics are coerced so Broad jump 95 / 100 cannot lexicographically compare as hit.
- `last_measured` is the latest real `goal_measurement.measured_on`, or null. Seed `client_key` `seed:*` rows and invented dates (2026-10-01) do not count. No data migration; stored `athlete_goal.status` is ignored on read.

- Named tracks / goals / rules seed is a local gitignored SQL file applied by `scripts/seed-athlete-tracks.mjs` (email from env). Migrations stay schema-only. The `tracks_v1` flag is enabled per athlete with `scripts/enable-tracks-flag.mjs`. Prod data is left in place.
- Personal emails, health notes, and the Phil seed files are out of the public tree.
- Every non-`external` program-create path inserts a General track (app, ComputeScreen, Worker `/api/data`, `create_track`).
- Unstamped `target_rpe = 1` is a Coach / preview proposal the athlete approves. Coach writes stamp `rpe_source`. Never rewritten silently.
- `worker/schema/tracks-v1.sql` matches Neon (`app.sql` style): no RLS / GRANT / `authenticated` / `get_current_athlete_id()`. Double-escaped `\\bohp\\b` and `tm_override_value` decimal regexes use a single backslash.

### tracks_v1 — multi-track programs, structured goals, MCP

Named tracks inside one program, progression / autoregulation rules, structured goals with measurement history, and workout notes. Behind `athlete.flags.tracks_v1`. Deadlift TM is not rewritten. General tracks are backfilled and created in app/seed code — not by an INSERT trigger, so data-only restore stays valid.

New MCP tools: `list_tracks`, `get_track`, `create_track`, `update_track`, `assign_exercise_to_track`, `get_track_progression`, `set_track_progression_rule`, `list_autoreg_rules`, `upsert_autoreg_rule`, `get_goals`, `upsert_goal`, `log_goal_measurement`, `get_goal_history`, `add_workout_note`, `update_athlete_target`, `update_program_meta`.

`preview_program_edits` accepts `week_start` and exercise `track` / `superset_group` / `rest_s` / `contacts`. `add_note` on program edits is still a coach-inbox message; real session notes use `add_workout_note`.
