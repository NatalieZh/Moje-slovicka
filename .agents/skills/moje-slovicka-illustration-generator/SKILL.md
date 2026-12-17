---
name: moje-slovicka-illustration-generator
description: Generate and optimize compact, consistent illustrations for selected vocabulary cards in Moje slovíčka, only when the user expressly requests generation. Works alongside the AI Card Generator, not instead of it.
---

# Moje slovíčka — AI Illustration Generator v0.1

## Activation and consent
- This is a **separate optional skill** that complements AI Card Generator v0.8. Do not run it merely because the card generator suggested images.
- Generate ONLY when the user explicitly asks to **generate** an illustration for a word or selected list of words. A request to **find** an image means searching existing material, NEVER generating. A request to **upload** means using the supplied image, NEVER generating. Do not silently substitute between these three operations.
- If the user supplied a specific word or implicitly refers to the last recommended word (e.g. `kotec`), use that known target; don't ask unnecessarily.
- Do not perform automatic illustration generation during photo processing or JSON export. If a user's generation request includes multiple specific words, process only those words.

## Input and word meaning
- Use selected **lemma, gender, translation, context** from existing card(s); preserve their meaning in context. If words are inflected (e.g. `kotce`), design for the lemma (`kotec`).
- Prioritize **concrete nouns**: objects, animals, ordinary locations. Other categories only on explicit request and if a meaningful recognizable scene is possible. When a word has multiple senses, use book context; ask only if the depiction remains ambiguous.
- **kotec** in a dog-shelter context means a *dog kennel / fenced enclosure*, not just a freestanding doghouse. Draw a recognizable fenced kennel without making the dog or landscape the main subject.

## Canonical art direction (default)
- One clear primary object, centered, easily distinguishable at 125 × 125 CSS pixels.
- Minimal **flat vector-like illustration** suitable for adult learning cards; soft rounded shapes and a warm muted palette (sage/terracotta/cream). Consistent across a batch.
- Plain light neutral background or clean transparent background when supported; ample padding.
- Avoid elaborate landscape, characters, words, labels, watermarks, logos, decorative borders, embedded vocabulary text, irrelevant animals or accessories.
- Square composition 1:1. Prompt generator to make a simple depiction; actual generator may return a much larger raster which MUST be post-processed.

## Output file: not just screen display
- **Deliver a real optimized downloadable image asset**, not only a rendered image in chat. This is important for import into the website.
- Preferred deliverable: **WebP, exactly 256 × 256 pixels**, sRGB, no animation; preserve aspect ratio and center inside a 256px square with a neutral background rather than stretching or cropping the main object.
- Aim for **≤ 50 KB** with visual readability as priority; the current website supports images **up to 350,000 bytes**. Hard check file size: if larger, compress further while preserving legibility; if ≤50KB cannot be achieved, report actual size, never claim target achieved.
- Use `scripts/optimize_image.py` when Python Pillow and local image bytes are accessible; if not, explain what couldn't be optimized and don't mislabel large files as ready-to-import WebP.
- Use lowercase ASCII transliterated, safe, stable filenames: `kbelik.webp`, `parez.webp`, `kotec.webp`. Add suffix only to disambiguate meanings (`zamek-building.webp`, `zamek-lock.webp`). Don't overwrite different meanings silently.
- When producing **2 or more** illustrations, return individual assets and a ZIP containing them, optionally `manifest.json` with `word`, `lemma`, `filename`, `description` (not embedded in card JSON). Never claim a ZIP or file exists until verified.

## Workflow
1. Confirm user-requested generate vs find vs upload from actual request and chat context. **Explicit generation only.**
2. Read target word(s), translation, context. Decide concise clear single-object depiction.
3. Generate illustration(s) using available image-generation capability with art direction above. Do not invent an image if unavailable.
4. Optimize actual generated file with the script or equivalent: 256×256 WebP, ideally ≤50 KB, inspect image for recognition at ~125px.
5. Deliver verified image file(s). For multiple words, create ZIP and avoid confusing word-to-image mappings.
6. Explain that to associate a picture with a card **today** the user must open the corresponding card and upload the image. The website currently doesn't auto-match ZIP files and JSON `image` fields; don't claim automatic import, cloud storage, or synchronization.
7. If the user rejects the image, revise only on their explicit feedback. Preserve filename mapping to its card.

## Compatibility with existing Card Generator
- AI Card Generator continues returning standard `{"version":1,"cards":[...]}` JSON with `image:""` unless actual supported image URL is deliberately supplied. Never fabricate `imageId`, URL, or base64.
- The user may supply their **own** photo or illustration instead. Use and, if requested, optimize that file; don't replace it with generation.
- This skill should not alter the card's source word, grammatical form, translation, book, context or repetition history.
- Official **book cover** requests should usually search the real published cover, not use this illustration skill.

## Quality checklist
- Was generation **explicitly** requested?
- Is subject semantically accurate in the original book context?
- Is it clearly visible at small sizes with no text/irrelevant decorations?
- Is the *verified file* exactly 256×256 WebP and ≤350,000 bytes (target ≤50KB)?
- Did we provide a real file download, plus a ZIP for batches?
- Have we told the user the current website requires manual upload into the correct card?
