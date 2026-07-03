#!/usr/bin/env node
'use strict';

/**
 * Apply catalog.json translations to a .po file — no API calls.
 *
 * Usage: node bin/seed-catalog.js it
 */
const fs = require('fs');
const { loadConfig, langById, pathsForLang } = require('../lib/config');
const { loadCatalog } = require('../lib/catalog');
const { parseBlocks, patchOne } = require('../lib/po');

const langId = process.argv[2] || '';
if (!langId) {
  console.error('Usage: node bin/seed-catalog.js <lang-id>');
  process.exit(1);
}

const cfg = loadConfig();
const lang = langById(cfg, langId);
const paths = pathsForLang(cfg, lang);

if (!fs.existsSync(paths.po)) {
  console.error(`PO missing: ${paths.po} — run: node bin/add-lang.js ${langId} ${lang.locale}`);
  process.exit(1);
}

const catalog = loadCatalog(cfg.catalogPath);
const blocks = parseBlocks(fs.readFileSync(paths.po, 'utf8'));
let patched = 0;
let available = 0;

for (const b of blocks) {
  if (b.msgstr !== b.msgid) continue;
  const entry = catalog[b.msgid];
  if (!entry) continue;
  const tr = entry[langId] || entry[lang.myMemoryCode];
  if (!tr || tr === b.msgid) continue;
  available++;
  if (patchOne(paths.po, b.msgid, tr)) patched++;
}

console.log(`${lang.locale}: catalog had ${available} hits, patched ${patched} entries in .po`);
console.log('Run: node bin/audit.js');
