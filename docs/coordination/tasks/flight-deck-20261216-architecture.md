---
record: task-handoff
standard: coordination-v1
task_id: flight-deck-20261216-architecture
title: Document the architecture and simplify the repository layout
folder: FLIGHT DECK
status: released
owner:
  tool: Codex
  session_id: 01a28060-ae12-72c2-b644-440496832f5b
  since: 2026-12-16T14:45-05:00
reviewers: []
coordinator: Pasta
project_owner: Eric
released_to: any
escalation_pending: false
closed_reason: none
branch: codex/flight-deck-architecture
base_branch: main
worktree: flight-deck-architecture/FLIGHT DECK
latest_commit: f147ad7
uncommitted_changes: none
depends_on: []
blocks: []
milestones:
  implementation_complete: yes
  verified: yes
  ready_for_owner_testing: yes
  accepted: no
  merged: no
  deployed: no
updated_at: 2026-12-16T14:52-05:00
updated_by: Codex 01a28060-ae12-72c2-b644-440496832f5b
---

# flight-deck-20261216-architecture — Architecture and repository layout

## Goal

Make Flight Deck easier to review. Document how the extension works and reduce clutter while keeping the explainer available for future edits.

## Acceptance criteria

- Readers can find a high-level architecture guide and follow a flight lookup.
- The repository is easier to navigate and the explainer source remains usable.

## Scope

- **In scope** — README, architecture guide, manifest paths, extension files and icons, dev preview, explainer references and this record.
- **Out of scope** — changes to lookup behavior, media production, coordination policy, publication and unrelated local files.
- **Shared resources touched** — none. Use temporary browser profiles and loopback servers for checks.

## Current state

The README now links to a high-level guide above the explainer. Chrome loads the repository root and uses the scripts and assets under `src/`. The original checkout retains its local coordination files and ignore changes. The task branch is ready for review. The latest commit field identifies the last implementation commit before this record.

## Completed

- Traced the extension, development preview and explainer entry points.
- Moved extension assets into `src/` and updated manifest, microphone, dev and recording paths.
- Added `docs/architecture.md` and linked it near the top of `README.md`.

## Remaining

Eric’s review and acceptance remain open. The branch is local.

## Blockers

None.

## Decisions needed (from Eric)

None for local work.

## Next step

Review `docs/architecture.md` from the README and try the Austin example using the preview instructions.

## Verification

| Check | Command | Result | State tested | When |
|---|---|---|---|---|
| Ownership and overlap | `git worktree list`, `git status --short -uall`, `git log --all --oneline -- docs/coordination/tasks` | passed | 45240af | 2026-12-16T14:45-05:00 |
| Unpacked Chromium and mic tab, first run | `node "$CHECKS/extension.cjs"` | failed | 45240af + runtime moves | 2026-12-16T14:47-05:00 |
| Unpacked Chromium with simulated microphone | `node "$CHECKS/extension.cjs"` | passed | 45240af + runtime moves | 2026-12-16T14:47-05:00 |
| Dev page and six explainer scenes | `node "$CHECKS/preview.cjs"` | passed | 45240af + runtime moves | 2026-12-16T14:49-05:00 |
| Script syntax | `for script in src/*.js explainer/demo/*.js explainer/demo/preview.mjs; do node --check "$script"; done` | passed | 7c9f44b | 2026-12-16T14:52-05:00 |
| Links and path comparison, first run | `python3 "$CHECKS/docs.py"` | failed | 7c9f44b + guide and README | 2026-12-16T14:52-05:00 |
| Links, manifest and runtime comparison | `python3 "$CHECKS/docs.py"` | passed | 7c9f44b + guide and README | 2026-12-16T14:52-05:00 |
| Final link and file checks | `python3 "$CHECKS/docs.py"`, `git diff --check 45240af HEAD`, `git diff --exit-code 7c9f44b HEAD -- src manifest.json dev explainer media` | passed | f147ad7 | 2026-12-16T14:52-05:00 |

**Verification limits** — `$CHECKS` referred to temporary local scripts. Browser checks used Playwright with mock API responses and a simulated microphone. Link checks resolved local files and anchors. Live providers, the public site and video production were outside the checks.

## Evidence

- `manifest.json`, `sidepanel.js`, `dev/dev.html` and `explainer/demo/stage.js` at 45240af.
- 7c9f44b groups the extension files and updates both previews.
- f147ad7 adds the guide and README link. The runtime matches the tested layout in 7c9f44b.

## Discrepancies found on resume

None.

## Log

- 2026-12-16T14:45-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · created · Checked ownership, branch, scope, dependencies and both checkouts. No overlapping tasks found.
- 2026-12-16T14:46-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Grouped the runtime under src/ and kept the manifest and preview URLs stable.
- 2026-12-16T14:47-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · The panel, icons, settings and permission page opened. Playwright rejected a permission grant scoped to the extension origin. Retrying in the disposable test profile.
- 2026-12-16T14:47-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Verified toolbar configuration, panel, icons, settings reload and the mic tab with a simulated device in a fresh Chromium profile.
- 2026-12-16T14:49-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Checked booking, returns, clarification, airline fallback, exploration and simulated voice. All six recording scenes loaded and responded to interaction.
- 2026-12-16T14:49-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Committed the verified layout in 7c9f44b using the existing project noreply identity.
- 2026-12-16T14:52-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Wrote the guide and linked it from the README with instructions for previewing without keys.
- 2026-12-16T14:52-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · updated · Fixed a missing quote in the temporary comparison script. All 18 documentation targets, script references, manifest permissions and extension logic checked against the baseline.
- 2026-12-16T14:52-05:00 · Codex 01a28060-ae12-72c2-b644-440496832f5b · released · Committed the guide in f147ad7. Ready for owner review on the local task branch. No push, merge or deployment.
