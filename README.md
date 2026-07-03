# WP PO Translate

Fill missing translations in WordPress **`.po`** files and compile **`.mo`** files for **any language**.

**New in v1.1**
- **`add-lang`** — bootstrap Italian (or any locale) from your existing Russian/Spanish `.po` in one command
- **`import-catalog` + `seed-catalog`** — reuse translations you already paid API quota for (instant, no cooldown)
- **`--fast` / `--turbo`** — parallel fill with shorter delays
- **LibreTranslate** + optional **DeepL** providers (fewer 429s than Google scrape alone)
- Catalog auto-saves every successful translation for the next language

---

## Add a new language from zero (example: Italian)

You have English + Russian. You want Italian without waiting days on API cooldowns.

### 1. Point `config.json` at your theme

```json
"projectRoot": "C:/Users/YOU/projects/use/kdr-coding",
"textDomain": "kdr-coding"
```

### 2. Create the Italian `.po` (copies all ~1600 msgids from Russian)

```powershell
cd C:\Users\Mqodi\projects\kdr-translate
node bin/add-lang.js it it_IT --from=ru
```

This creates `languages/it_IT.po` and adds `"it"` to `config.json`.

### 3. Build the cache from languages you already translated

```powershell
node bin/import-catalog.js
```

Imports every translated string from `es_ES.po`, `ru_RU.po`, etc. into `catalog.json` (local only, gitignored).

### 4. Instant fill from cache (no API, no cooldown)

```powershell
node bin/seed-catalog.js it
```

Only fills strings that exist in the catalog (usually 0 for a brand-new lang unless you had `it` entries in catalog — the win is on **re-runs** and after `fill` saves to catalog).

### 5. Translate the rest — fast mode

```powershell
node bin/fill.js it --fast
```

`--fast` = 400ms delay, 3 parallel workers. If you get HTTP 429:

```powershell
node bin/fill.js it --delay=1500 --concurrency=1
```

### 6. Compile and deploy

```powershell
powershell -File compile.ps1
```

Upload `languages/it_IT.mo` + `languages/kdr-coding-it_IT.mo`, purge cache, add `it` to your theme lang switcher.

---

## Avoid cooldown / rate limits (honest guide)

| Method | Speed | Cooldown risk |
|--------|-------|----------------|
| `import-catalog` + `seed-catalog` | **Instant** | None (offline) |
| `fill` with growing `catalog.json` | Fast on 2nd+ language | Low |
| MyMemory + `$env:MM_EMAIL` | ~50k words/day | Medium |
| `--fast` (parallel) | 3× faster | **Higher** 429 risk |
| **DeepL API** (`DEEPL_API_KEY`) | Fast, reliable | **Low** (paid/free tier) |
| Self-hosted LibreTranslate | Fast | **None** (your server) |
| Google scrape fallback | Slow | **High** (hours-long bans) |

**There is no magic way to blast 1600 strings through free public APIs with zero limits.** The tool minimizes waiting by:

1. Caching every success in `catalog.json`
2. Rotating providers: `mymemory` → `libre` → `google`
3. Letting you use **DeepL** or your own **LibreTranslate** URL

### DeepL (recommended if you hate waiting)

1. Get a free API key at [deepl.com/pro-api](https://www.deepl.com/pro-api)
2. `$env:DEEPL_API_KEY = "your-key:fx"`
3. `node bin/fill.js it --providers=deepl --fast`

### Self-hosted LibreTranslate (no cooldown)

Run LibreTranslate locally or on a VPS, then in `config.json`:

```json
"libreUrl": "http://localhost:5000",
"providers": ["libre"]
```

---

## All commands

```powershell
node bin/audit.js
node bin/extract.js ru
node bin/add-lang.js it it_IT --from=ru
node bin/import-catalog.js
node bin/seed-catalog.js it
node bin/fill.js it --fast
node bin/fill.js ru --delay=2500 --concurrency=1
node bin/fill.js de --providers=deepl,mymemory
node bin/export.js
powershell -File compile.ps1
```

### Fill flags

| Flag | Effect |
|------|--------|
| `--fast` | 400ms delay, 3 workers |
| `--turbo` | 0ms delay, 6 workers (aggressive — expect 429) |
| `--delay=800` | Custom pause between requests |
| `--concurrency=2` | Parallel strings |
| `--providers=deepl,libre,mymemory,google` | Provider order |
| `--clean-progress` | Drop failed progress cache |

---

## Add any language to config

```json
{ "id": "it", "locale": "it_IT", "myMemoryCode": "it" }
```

ISO codes: `de`, `fr`, `pt`, `ja`, `pl`, `tr`, …

---

## Privacy — safe to publish on GitHub

Do **not** commit: `config.json`, `catalog.json`, `state/`, `node_modules/`.

See **[DEPLOY.md](./DEPLOY.md)** for GitHub publish steps.

---

## License

MIT
