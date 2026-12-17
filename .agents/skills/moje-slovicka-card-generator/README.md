# AI Card Generator for Moje slovíčka v0.8

This is a portable instruction-based skill (`SKILL.md`). Use in an AI application with skill support, or give its instructions to a capable AI chat along with photos. Requires visual understanding to inspect markings.

- Default: mixed-mode marked-word extraction; no guessing from margin marks.
- Choose Czech–Russian or Czech–Ukrainian. The selection controls translations and notes, not the language of Czech words or examples. Export one dictionary pair per file with its root `dictionaryPair`.
- **New:** suggest simple illustrations for a few concrete words, but **never search or generate unless explicitly requested**. Support user's own picture.
- Images are not auto-included in JSON. Website upload remains separate until implemented.

The ZIP package is documentation/instructions, not an AI model or a website extension.


v0.7: noun display uses dictionary form with gender as heading, source inflection below; alphabetic dictionary sorting A–Z / Z–A by Czech base lemma/display word, not gender prefix. Site must implement UI changes separately.
