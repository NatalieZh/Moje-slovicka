# Architecture and migration boundaries

## Agreed decisions

- Reference: v0.4.18; preserve Botanical Editorial, both themes and existing UX.
- Visual Studio, TypeScript, browser ES modules; no Vue, Vite or backend.
- Keep localStorage and its existing schema, keys, IDs, books and reviews.
- Separate UI, application use cases, domain rules and storage adapters incrementally.
- Keep learning language independent from UI locale; support cs/en before adding languages.
- Public repository. GitHub Pages publication uses the manually dispatched workflow after owner approval.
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

- Books are linked by title although book metadata has IDs.
- Review counts and history can differ; preserve both without recomputation.
- Review mode is circular. Preserve that behavior during decomposition.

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

Import matching and omitted-field handling are now separated as described in
issue #4 below.
No database, storage schema or data migration is introduced.

Validation includes strict compilation, command-level identity/history and
failure checks, and isolated browser comparisons against the unchanged HTML
reference at mobile and desktop widths in both themes. The historical module
and original reference HTML are not deployed.


## Safe import planning (issue #4)

`card-files.ts` validates version-1 files and legacy root arrays, copying only
editable string fields. Optional fields remain absent when omitted; empty
strings are retained as explicit clearing. IDs, progress and unrelated fields
in the source file are never copied to existing cards. An optional root language
must be cs/en and match the selected target dictionary. A malformed row rejects
the whole file before a preview can be committed.

`import-plan.ts` separates matching, bulk decisions and batch application.
Candidates include exact word/context matches and related word/lemma examples;
the UI exposes each candidate's word, book and context for an explicit choice.
An explicit bulk update prefers a unique exact word/context match, narrowed by
book when supplied. Otherwise it can select a unique related candidate within
the specified book (or across all books when omitted). Ambiguous matches and
candidates from a different explicitly specified book remain skipped. Choices
are displayed with full candidate details and an action count before confirmation.
Default row choices skip existing candidates and repeated batch identities
(word/context/book); a user can explicitly override them or bulk-create copies.
Two rows cannot update one card in the same batch. Missing targets and unknown
decisions fail instead of falling back to a new card.

The preview captures its target language and a signature of that dictionary's
cards. A language switch retains the preview and row decisions but requires
returning to its target before committing. Application commands always apply
to the preview's language, independently of the current UI language. If the
cards changed after preview, the signature check rejects the stale plan before
applying any row. Restoring a backup clears any previous preview.

The application revalidates content and decisions inside the serialized snapshot
transaction. Only content supplied by the file is assigned on an update;
existing IDs, counters, reviews and unknown stored fields remain untouched.
The full batch is published only after persistence succeeds. A failed write
leaves the original data and preview reusable. No storage schema change or
migration is involved.


## Book links and media (issue #5)

Book links use the existing card title field. An exact title takes precedence,
with a unique whitespace-trimmed match for legacy references. Renames update
the linked cards and retain the book record and card history.

The media policy defines accepted upload types and the 350,000-byte limit.
Unsupported saved values are flagged in the UI and survive ordinary edits.
Illustration generation and image search are separate from upload. Attaching
an image requires an explicit file selection or entering an image URL.


## Interface and dictionary languages (issue #6)

`src/locales/index.ts` selects the Russian interface resources. The build fills
the placeholders in `index.html` from the page resource. Screens use the same
locale for messages that depend on application state.

`src/domain/learning-languages.ts` defines each dictionary's label, collation,
and noun rules. Switching dictionaries selects the corresponding collection
and display rules. The version-2 snapshot stores the active dictionary and
the existing Czech and English collections. Extending dictionary support
requires a language configuration and compatible snapshot initialization.

## Czech–Ukrainian dictionary (issue #45)

The version-2 snapshot retains `languages.cs` (CZ–RU) and `languages.en`
(EN–RU). It can also contain `languages["cs-uk"]` (CZ–UK). Opening an older
snapshot supplies an empty CZ–UK collection in memory. An active `en`
selection opens CZ–RU and retains the English collection in storage and backups.
Opening saved data does not write to localStorage. Both Czech dictionaries use
the current review fields: forward progress lives on the card and reverse
progress in `reverseReview`.

The version-1 card import uses a root `dictionaryPair` field with the stable
IDs `cs-ru`, `cs-uk` and `en-ru`. The first code describes `word` and
`context`. The second describes `translation`. The legacy `language` field accepts `cs`
and `en` as aliases for `cs-ru` and `en-ru`. Both fields may be present if
they agree. Untagged files and legacy arrays are treated as `cs-ru`. The
selected destination must match the file before candidate lookup, and a
preview can only apply its decisions to that collection.
