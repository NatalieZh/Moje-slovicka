# Moje slovíčka import format

Export one UTF-8 JSON file for the selected pair: root `version: 1`, `dictionaryPair: "cs-ru"` or `"cs-uk"`, and a `cards` array. Use the same selected pair in the app before importing. Omit the legacy root `language` field: `language: "cs"` is a legacy alias for `cs-ru`, so it conflicts with `cs-uk`.

Examples from the same synthetic Czech passage:

```json
{
  "version": 1,
  "dictionaryPair": "cs-ru",
  "cards": [
    {
      "word": "kbelík",
      "lemma": "kbelík",
      "gender": "ten",
      "partOfSpeech": "podstatné jméno",
      "context": "Vzala kbelík vody a vrátila se na zahradu.",
      "translation": "ведро",
      "book": "Ukázková stránka",
      "note": "Ten kbelík; kbelík vody — ведро воды.",
      "image": ""
    }
  ]
}
```

```json
{
  "version": 1,
  "dictionaryPair": "cs-uk",
  "cards": [
    {
      "word": "kbelík",
      "lemma": "kbelík",
      "gender": "ten",
      "partOfSpeech": "podstatné jméno",
      "context": "Vzala kbelík vody a vrátila se na zahradu.",
      "translation": "відро",
      "book": "Ukázková stránka",
      "note": "Ten kbelík; kbelík vody — відро води.",
      "image": ""
    }
  ]
}
```

`word`, `translation`, `context` must be nonempty strings. All other displayed fields are optional strings. New imports do not contain `known`, `missed`, `reviews`, `id`, or `imageSuggestion`. Do not invent image URLs. Photo/image recommendations are in a separate assistant message, never in the import JSON. The UI retains text-only cards as valid cards.
