#!/usr/bin/env node
'use strict';

/**
 * Fill untranslated msgids in a .po file.
 *
 * Usage:
 *   node bin/fill.js es
 *   node bin/fill.js it --fast
 *   node bin/fill.js ru --concurrency=3 --delay=800
 *   node bin/fill.js de --providers=deepl,mymemory
 *   node bin/fill.js es --clean-progress
 */
const fs = require('fs');
const { loadConfig, langById, pathsForLang } = require('../lib/config');
const { getUntranslated, patchOne, isLikelyProperNoun } = require('../lib/po');
const { sleep, translateText, deeplTranslateBatch, loadCatalog, remember, saveCatalog } = require('../lib/translate');

const args = process.argv.slice(2);
const langId = args.find((a) => !a.startsWith('--')) || '';
const cleanProgress = args.includes('--clean-progress');
const googleOnly = args.includes('--google');
const fastMode = args.includes('--fast');
const turboMode = args.includes('--turbo');
const delayOverride = args.find((a) => a.startsWith('--delay='));
const concurrencyOverride = args.find((a) => a.startsWith('--concurrency='));
const providersOverride = args.find((a) => a.startsWith('--providers='));

if (!langId) {
  console.error(
    'Usage: node bin/fill.js <lang-id> [--fast|--turbo] [--concurrency=3] [--delay=800] [--providers=deepl,libre,mymemory,google]'
  );
  process.exit(1);
}

const cfg = loadConfig();
const lang = langById(cfg, langId);
const paths = pathsForLang(cfg, lang);

let progress = fs.existsSync(paths.progress)
  ? JSON.parse(fs.readFileSync(paths.progress, 'utf8'))
  : {};

if (cleanProgress) {
  let removed = 0;
  for (const [k, v] of Object.entries(progress)) {
    if (v === k) {
      delete progress[k];
      removed++;
    }
  }
  fs.writeFileSync(paths.progress, JSON.stringify(progress, null, 2));
  console.log(`Cleaned ${removed} failed entries from progress-${lang.id}.json`);
  if (args.length === 2) process.exit(0);
}

let delayMs = delayOverride
  ? Number(delayOverride.split('=')[1])
  : turboMode
    ? 0
    : fastMode
      ? cfg.translate.fastDelayMs ?? 400
      : cfg.translate.delayMs;

let concurrency = concurrencyOverride
  ? Math.max(1, Number(concurrencyOverride.split('=')[1]))
  : turboMode
    ? cfg.translate.turboConcurrency ?? 6
    : fastMode
      ? cfg.translate.fastConcurrency ?? 3
      : cfg.translate.concurrency ?? 1;

let providers = providersOverride
  ? providersOverride.split('=')[1].split(',').map((p) => p.trim())
  : googleOnly
    ? ['google']
    : cfg.translate.providers;

const email =
  process.env.MM_EMAIL || process.env.KDR_MM_EMAIL || cfg.translate.email || '';
const deeplApiKey = process.env.DEEPL_API_KEY || cfg.translate.deeplApiKey || '';
const libreApiKey = process.env.LIBRETRANSLATE_API_KEY || cfg.translate.libreApiKey || '';

const need = getUntranslated(paths.po, progress);
console.log(`${lang.locale}: ${need.length} strings to translate`);
console.log(
  `Providers: ${providers.join(' → ')} | delay ${delayMs}ms | concurrency ${concurrency} | retries ${cfg.translate.maxRetries}`
);
if (!email && providers.includes('mymemory')) {
  console.log('Tip: set MM_EMAIL in config.json or $env:MM_EMAIL for 50k words/day on MyMemory.');
}
if (providers.includes('deepl') && !deeplApiKey) {
  console.log('Tip: DeepL needs DEEPL_API_KEY (free tier: https://www.deepl.com/pro-api)');
}
if (fastMode || turboMode) {
  console.log('Fast mode uses more parallel requests — if you hit 429, slow down: --delay=1500 --concurrency=1');
}

const failed = fs.existsSync(paths.failed)
  ? JSON.parse(fs.readFileSync(paths.failed, 'utf8'))
  : [];

let ok = 0;
let skip = 0;
let writeLock = Promise.resolve();
const catalog = loadCatalog(cfg.catalogPath);

function lockedPatch(msgid, msgstr) {
  writeLock = writeLock.then(() => patchOne(paths.po, msgid, msgstr));
  return writeLock;
}

function lockedWriteProgress() {
  writeLock = writeLock.then(() =>
    fs.writeFileSync(paths.progress, JSON.stringify(progress, null, 2))
  );
  return writeLock;
}

function lockedWriteFailed() {
  writeLock = writeLock.then(() => fs.writeFileSync(paths.failed, JSON.stringify(failed, null, 2)));
  return writeLock;
}

async function translateOne(text, index) {
  process.stdout.write(`\n[${index + 1}/${need.length}] `);

  try {
    const translated = await translateText(text, {
      langId: lang.id,
      myMemoryCode: lang.myMemoryCode,
      catalogPath: cfg.catalogPath,
      catalog,
      providers,
      maxRetries: cfg.translate.maxRetries,
      email,
      googleCooldownMs: cfg.translate.googleCooldownMs,
      myMemoryCooldownMs: cfg.translate.myMemoryCooldownMs,
      libreCooldownMs: cfg.translate.libreCooldownMs,
      deeplCooldownMs: cfg.translate.deeplCooldownMs,
      libreUrl: cfg.translate.libreUrl,
      libreApiKey,
      deeplApiKey,
    });

    if (!translated) throw new Error('Empty translation');
    if (translated === text && !isLikelyProperNoun(text)) {
      throw new Error('Translation identical to source');
    }

    progress[text] = translated;
    await lockedWriteProgress();

    if (await lockedPatch(text, translated)) {
      ok++;
      console.log('OK');
    } else {
      console.log('OK (cached; multiline PO entry — run compile after fill)');
    }
  } catch (e) {
    skip++;
    failed.push({ text: text.slice(0, 100), error: e.message, at: new Date().toISOString() });
    await lockedWriteFailed();
    console.log(`SKIP — ${e.message}`);
  }

  if (delayMs > 0) await sleep(delayMs);
}

async function runPool(items, poolSize, worker) {
  let next = 0;
  const runners = Array.from({ length: poolSize }, async () => {
    while (next < items.length) {
      const i = next++;
      await worker(items[i], i);
    }
  });
  await Promise.all(runners);
}

(async () => {
  const useDeepLBatch =
    deeplApiKey &&
    providers.length === 1 &&
    providers[0] === 'deepl' &&
    need.length > 1;

  if (useDeepLBatch) {
    const BATCH = 40;
    console.log(`DeepL batch mode: ${Math.ceil(need.length / BATCH)} API calls`);
    for (let i = 0; i < need.length; i += BATCH) {
      const slice = need.slice(i, i + BATCH);
      process.stdout.write(`\n[batch ${Math.floor(i / BATCH) + 1}] ${slice.length} strings… `);
      try {
        const translated = await deeplTranslateBatch(slice, lang.myMemoryCode, deeplApiKey);
        for (let j = 0; j < slice.length; j++) {
          const text = slice[j];
          const tr = translated[j];
          if (!tr || (tr === text && !isLikelyProperNoun(text))) continue;
          progress[text] = tr;
          remember(catalog, lang.id, text, tr);
          if (patchOne(paths.po, text, tr)) ok++;
        }
        saveCatalog(cfg.catalogPath, catalog);
        fs.writeFileSync(paths.progress, JSON.stringify(progress, null, 2));
        console.log('OK');
      } catch (e) {
        console.log(`FAIL — ${e.message}`);
        skip += slice.length;
      }
      if (delayMs > 0 && i + BATCH < need.length) await sleep(delayMs);
    }
  } else {
    await runPool(need, concurrency, translateOne);
  }

  await writeLock;
  console.log(`\nDone. Translated: ${ok}, skipped: ${skip}`);
  if (skip) console.log(`Failed list: ${paths.failed}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
