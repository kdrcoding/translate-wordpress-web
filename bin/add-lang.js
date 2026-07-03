#!/usr/bin/env node
'use strict';

/**
 * Add a new language from scratch (copy all msgids from an existing .po).
 *
 * Usage:
 *   node bin/add-lang.js it it_IT
 *   node bin/add-lang.js it it_IT --from=ru
 *   node bin/add-lang.js de de_DE --from=ru --no-config
 */
const fs = require('fs');
const path = require('path');
const { loadConfig, langById, pathsForLang, ROOT } = require('../lib/config');
const { bootstrapFromReference } = require('../lib/po');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const langId = args[0] || '';
const locale = args[1] || '';
const fromFlag = flags.find((f) => f.startsWith('--from='));
const fromId = fromFlag ? fromFlag.split('=')[1] : '';
const skipConfig = flags.includes('--no-config');

if (!langId || !locale) {
  console.error('Usage: node bin/add-lang.js <id> <locale> [--from=ru] [--no-config]');
  console.error('Example: node bin/add-lang.js it it_IT --from=ru');
  process.exit(1);
}

const cfg = loadConfig();
const refLang = fromId ? langById(cfg, fromId) : cfg.languages[0];
const refPaths = pathsForLang(cfg, refLang);

if (!fs.existsSync(refPaths.po)) {
  console.error(`Reference PO missing: ${refPaths.po}`);
  process.exit(1);
}

const poFile = `${locale}.po`;
const destPo = path.join(cfg.languagesDir, poFile);

if (fs.existsSync(destPo)) {
  console.error(`Already exists: ${destPo}`);
  console.error('Delete it first or use fill.js on the existing file.');
  process.exit(1);
}

const count = bootstrapFromReference(refPaths.po, destPo, locale, cfg.textDomain);
console.log(`Created ${destPo} with ${count} strings (msgstr = English msgid).`);
console.log(`Reference: ${refLang.locale}.po`);

const configPath = path.join(ROOT, 'config.json');
if (!skipConfig) {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  raw.languages = raw.languages || [];
  if (!raw.languages.some((l) => l.id === langId)) {
    raw.languages.push({
      id: langId,
      locale,
      myMemoryCode: langId,
      comment: locale,
    });
    fs.writeFileSync(configPath, JSON.stringify(raw, null, 2) + '\n', 'utf8');
    console.log(`Updated config.json → added language "${langId}" (${locale})`);
  }
}

console.log('\nNext steps:');
console.log(`  node bin/import-catalog.js          # cache existing es/ru into catalog`);
console.log(`  node bin/seed-catalog.js ${langId}   # instant fill from catalog (no API)`);
console.log(`  node bin/fill.js ${langId} --fast    # translate the rest`);
console.log('  powershell -File compile.ps1');
console.log('\nTheme: add the locale to your WordPress lang switcher (e.g. ?lang=it).');
