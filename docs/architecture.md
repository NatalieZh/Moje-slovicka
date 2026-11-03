# Architecture and migration boundaries

## Agreed decisions

- Reference: v0.4.18; preserve Botanical Editorial, both themes and existing UX.
- Visual Studio, TypeScript, browser ES modules; no Vue, Vite or backend.
- Keep localStorage and its existing schema, keys, IDs, books and reviews.
- Separate UI, application use cases, domain rules and storage adapters incrementally.
- Keep learning language independent from UI locale; support cs/en before adding languages.
- Private repository for now. Revisit visibility and GitHub Pages later.
- Database, authentication, cloud sync and PWA are later work, not implemented features.
- Database migrations require explicit user approval.

## First increment

The original HTML remains unchanged. The working copy separates markup, CSS and
the browser script, then extracts dictionary display rules into a typed module.
The former compatibility module remains untouched as a historical reference,
but is no longer imported or included in the build. The live application now
compiles only TypeScript, with strict checks.

The build publishes only markup, CSS, compiled modules and the two AI Skill ZIPs.
Personal JSON backups, the handoff, the reference HTML and local user media are
not part of the site output. There is no deployment workflow yet.

## Target boundaries

```text
UI -> application use cases -> domain rules
             |
       storage interfaces
             ^
      localStorage adapter
```

Keep atomic snapshot saves initially. Introduce separate Card, Book and Progress
repository interfaces only with a shared transaction boundary, without changing
the persisted schema in this phase. Future adapters must preserve card identity.

## Known baseline risks to resolve in separate issues

- Import update blanks optional fields omitted from the file.
- Matching by lemma can select a different context or book.
- Import ignores language and unknown version.
- Books are linked by title although book metadata has IDs.
- Review counts and history can differ; preserve both without recomputation.
- Language configuration and sorting are hardcoded; review mode is circular,
  not spaced repetition. Preserve that behavior during decomposition.

## Safe localStorage persistence

The typed adapter validates the existing version-2 snapshot without stripping
unknown fields or recomputing counters/history. Only an absent key permits the
prototype's original sample initialization or old-key compatibility path.
Invalid current data and invalid legacy data are never overwritten automatically.

VocabularySession serializes changes against the last successful snapshot.
Rejected edits do not change the committed UI data, later writes, or exports.
Import retains its preview after failure. Editors retain input for retry, and
review navigation advances only after a successful write. Restore validates
before confirmation and uses the same commit boundary.

Load errors open a native modal dialog over the existing app, using the current
modal styles. It offers exact raw-data download, retry and validated backup
restore. The background is inert, keyboard focus stays in the dialog and Escape
does not dismiss it while the data is unavailable. After successful loading the
dialog closes and focus returns to the app. No database or schema change is involved. This phase
does not implement cross-tab conflict resolution or cloud synchronization.

## Activity feedback

Loading, file reading, import, restore, exports and snapshot writes use a shared
UI activity boundary. It paints a spinner and operation label before synchronous
work, temporarily disables controls and rejects repeated operation calls. The
status lives inside an open native dialog when present. Cleanup runs on success
and failure, preserving entered form values and restoring control/focus states.
No fabricated percentages are used. Quick operations retain the activity state
for at least 500 ms to avoid an imperceptible flash; actual work starts after the
first paint, and only visual cleanup waits for that minimum. Exports report
file preparation, not completion of the browser's download.

File references are captured synchronously after selection. Busy captions retain
the connected file input rather than replacing label contents. Reading and
validation have separate status labels and rendering opportunities. Backup
replacement confirmation happens after activity cleanup and before the write
activity starts, so waiting for consent is never reported as restoration work.

## Acceptance before broader rollout

Use synthetic data in an isolated browser profile/origin. Compare all five pages,
mobile/desktop widths, both themes, books, import preview, updates, study, backup
and offline Skill downloads with the baseline. Check ID and history preservation
through edits, imports and reloads. Never run tests against live user storage.

Automated module/build checks do not replace browser visual acceptance.


## Typed screens and application commands (issue #3)

The composition root (`src/main.ts`) connects browser storage, theme preferences
and VocabularyApplication to the UI. Home, Dictionary, Add, Study and Help have
separate typed modules under `src/ui/screens/`; the two editors have their own
modules. Static markup, CSS, IDs and screen content retain the v0.4.18 baseline.

The UI sends card, book, language, import and review commands through
VocabularyCommands. VocabularySession still serializes and validates atomic
snapshot saves. VocabularyApplication publishes the committed snapshot only
after persistence succeeds. UI code has no direct localStorage access, and
renders, closes editors or advances study only after a successful command.
Existing counters and reviews are preserved independently.

Declarative `data-click/change/input/submit` attributes are dispatched through
explicit event listeners. Dynamic book, dictionary and import controls use the
same bindings; keyboard activation and image error handling use listeners too.
There is no window function bridge or executable inline event attribute in the
live application. Theme persistence is behind a separate preference adapter.

The legacy import matching and omitted-field behavior are deliberately retained
for issue #4. Book title links and media policy remain compatible pending #5.
No database, storage schema or data migration is introduced.

Validation includes strict compilation, command-level identity/history and
failure checks, and isolated browser comparisons against the unchanged HTML
reference at mobile and desktop widths in both themes. The historical module
and original reference HTML are not deployed.
