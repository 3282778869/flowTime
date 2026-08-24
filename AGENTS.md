# FlowTime Repository Instructions

## Project status

This repository is currently in product planning. Do not start application or backend implementation unless the user explicitly asks to move beyond planning.

The current MVP is **MVP Alpha**, a local-first, invitation-only mobile build. Its primary path is:

```text
create an important date -> view it on the key-time dashboard or calendar -> see calculations -> set a local reminder
```

## Source of truth

Use the document responsible for the question. Do not resolve conflicts by choosing the easiest implementation.

| Question | Source of truth |
| --- | --- |
| Product goals and experience principles | `product.md` |
| Version scope, gates, and feature IDs | `docs/specs/roadmap.md` |
| User success and failure flows | `docs/specs/user-flow.md` |
| Date, recurrence, calendar, and reminder semantics | `docs/specs/date-rules.md` |
| Entities, ownership, sync, conflict, and deletion | `docs/specs/data-model.md` |
| Data collection, encryption, sharing, retention, and consent | `docs/specs/privacy.md` |
| Detailed technical baseline | `docs/specs/technical-design.md` |
| Consolidated MVP brief | `docs/product.md` |
| Consolidated architecture and target layout | `docs/architecture.md` |
| Execution phases, tasks, and acceptance criteria | `docs/tasks.md` |
| Consolidated business flow diagrams | `docs/business-flow.md` |
| MVP core feature flows and cross-feature effects | `docs/core-feature-flow.md` |
| Screen inventory, navigation, and page-level flows | `docs/page-flow.md` |
| UI/UX principles, tokens, components, states, and accessibility | `docs/ui-ux-design.md` |
| Theme colors and component visual preview | `docs/theme-preview.html` |
| Clickable HTML wireframe | `docs/wireframe/index.html` |

Specialist documents in `docs/specs/` take precedence over consolidated summaries in `docs/`. `docs/specs/roadmap.md` is authoritative about when a feature ships. If documents conflict, stop the affected implementation and update the authoritative document first.

## Non-negotiable product constraints

- Core local features must work without an account or network.
- Login must never imply sync. Sync is separate, optional, and off by default.
- MVP Alpha has no account, backend, cloud sync, cloud backup, relationship sharing, media attachments, lunar calendar, solar terms, commerce, or AI.
- Time values are a tagged union of `floating_date`, `zoned_datetime`, and `instant`. Never collapse them into one timestamp field.
- Unknown birth time must remain unknown. Never substitute 00:00 or show precision the user did not provide.
- Cycle data is sensitive. Alpha predicts only the next period start range. V1.1 may expose gated phase estimates, including fertile and predicted-ovulation ranges, only after the documented health, algorithm, and compliance gates; no version may expose a “safe period,” contraceptive guarantee, diagnosis, or treatment claim.
- Cycle, precise birth data, and media require separate consent domains in versions that support cloud features.
- Readable JSON/CSV export is not a backup. Alpha requires a versioned encrypted backup with validation, preview, rollback, and notification rebuild.
- Business containers, keys, indexes, exports, and sensitive preferences must be excluded from OS backup and device migration. Do not imply that iCloud/Google backup can restore them.
- User content, exact dates, notes, locations, cycle facts, keys, and tokens must not enter ordinary logs or analytics.
- Deletion includes facts, derived data, notifications, caches, temporary exports, and applicable key references.
- Ordinary content may use an encrypted trash period; cycle data, precise birth data, and photos must offer immediate permanent deletion. Alpha local deletion must not depend on a sync outbox or server tombstone.

## Architecture rules

- Prefer the monorepo and dependency direction in `docs/architecture.md`: `UI -> Application -> Domain`; infrastructure implements ports owned by inner layers.
- Domain packages must not depend on React Native, SQLite, HTTP, or platform SDKs.
- Inject clock, timezone provider, ID generation, and randomness. Do not read system time directly in domain logic.
- Keep one implementation of date and recurrence rules. UI, repositories, and platform adapters may format or persist results but must not reimplement calculations.
- All local business queries must be scoped to the active `container_id`.
- Persist user facts and revisions transactionally. Run notification/platform work after commit through durable, idempotent jobs.
- Treat occurrences, calendar projections, milestones, and prediction snapshots as rebuildable derived data.
- Do not create placeholder `api`, `worker`, login, or sync surfaces before the applicable decision gate.
- Use versioned runtime schemas for backups, migrations, remote configuration, and future sync contracts.

## Delivery workflow

1. Before implementation, confirm the task is in the target version in `docs/specs/roadmap.md` and its prerequisites in `docs/tasks.md` are complete.
2. Link work to an `FT-*` feature ID, target version, owner, specification, and acceptance evidence.
3. Update the authoritative specification before changing date semantics, health behavior, privacy boundaries, backup format, or deletion behavior.
4. Keep changes narrowly scoped. Do not add post-MVP infrastructure as speculative scaffolding.
5. Use migrations for persisted schema changes and preserve original time semantics during migration.
6. Any scope expansion requires a `CHG-YYYY-NNN` record with tradeoffs, privacy/health impact, owner, and rollback plan.

## Verification expectations

- Date behavior must pass the frozen vectors in `docs/specs/date-rules.md`, including leap years, February 29, month ends, DST, timezone changes, recurrence identity, and precision propagation.
- Storage changes require tests for transactions, container isolation, migrations, encryption failure, process death, and recovery.
- Notification changes require real-device checks for permission denial, scheduling limits, restart, timezone changes, cancellation, and deduplication.
- Backup changes require wrong-password, tampering, truncation, incompatible schema, cancellation, low-space, rollback, and clean-install restore tests.
- Cycle changes require the signed health specification and tests for insufficient data, low confidence, regular prediction, pause, edit, deletion, and stale-reminder cancellation.
- Privacy-sensitive changes require checks that forbidden fields do not appear in logs, analytics, lock-screen text, task previews, shares, or temporary files.
- A test is not optional when its failure could cause data loss, privacy exposure, an incorrect date, or resurrection of deleted data.

## Planning gates

- **G0** must decide Alpha platform, minimum OS, staffing, technical baseline, age check, and health review before implementation estimates are committed.
- **G1** occurs after Alpha and decides whether account and optional sync block Public, ship in a controlled rollout, or move to V1.1.
- **G2** gates Public release and covers solar-term accuracy, compliance, stability, recovery, support, and rollback.
- **G3** gates V1.1 relationship, media, and platform component scope.
- **G4** gates V2 commerce, entertainment content, AI, and wearable scope.

Never treat an unrecorded verbal decision as a scope change. Do not promise delivery dates, end-to-end encryption, guaranteed notification delivery, or zero data loss without the corresponding reviewed design and evidence.
