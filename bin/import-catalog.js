#!/usr/bin/env node
'use strict';

/**
 * Import translated strings from existing .po files into catalog.json.
 * Run this before seed-catalog when adding a new language — makes new langs faster.
 *
 * Usage: node bin/import-catalog.js
 */
const fs = require('fs');
const { loadConfig, pathsForLang } = require('../lib/config');
const { loadCatalog, saveCatalog, importFromPo } = require('../lib/catalog');

const cfg = loadConfig();
let catalog = loadCatalog(cfg.catalogPath);
let total = 0;

for (const lang of cfg.languages) {
  const paths = pathsForLang(cfg, lang);
  if (!fs.existsSync(paths.po)) {
    console.log(`${lang.locale}: skip (no .po)`);
    continue;
  }
  const added = importFromPo(catalog, paths.po, lang.id);
  total += added;
  console.log(`${lang.locale}: imported ${added} strings → catalog`);
}

saveCatalog(cfg.catalogPath, catalog);
console.log(`\nCatalog saved: ${cfg.catalogPath} (${Object.keys(catalog).length} msgids)`);
