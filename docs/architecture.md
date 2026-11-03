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
The remaining JavaScript is deliberately retained in a compatibility module.
Inline handlers are temporarily bridged to window; removing them belongs to the
UI decomposition task. This is an intermediate state, not the final architecture.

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

- Invalid current storage can be replaced by legacy/sample data during load.
- Import update blanks optional fields omitted from the file.
- Matching by lemma can select a different context or book.
- Some actions show completion even when persistence fails.
- Restore validation is shallow; import ignores language and unknown version.
- Books are linked by title although book metadata has IDs.
- Review counts and history can differ; preserve both without recomputation.
- Language configuration and sorting are hardcoded; review mode is circular,
  not spaced repetition. Preserve that behavior during decomposition.

## Acceptance before broader rollout

Use synthetic data in an isolated browser profile/origin. Compare all five pages,
mobile/desktop widths, both themes, books, import preview, updates, study, backup
and offline Skill downloads with the baseline. Check ID and history preservation
through edits, imports and reloads. Never run tests against live user storage.

Automated module/build checks do not replace browser visual acceptance.
