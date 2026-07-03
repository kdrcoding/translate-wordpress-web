#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { loadConfig, pathsForLang } = require('../lib/config');
const { audit } = require('../lib/po');

const cfg = loadConfig();
console.log('Translation coverage:\n');

for (const lang of cfg.languages) {
  const paths = pathsForLang(cfg, lang);
  if (!fs.existsSync(paths.po)) {
    console.log(`${lang.locale}: PO file missing (${paths.po})`);
    continue;
  }
  const r = audit(paths.po);
  const pct = r.total ? ((r.trans / r.total) * 100).toFixed(1) : '0';
  console.log(
    `  ${lang.locale}.po  translated: ${r.trans}  still-english: ${r.same}  (${pct}%)`
  );
}
