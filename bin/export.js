#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { loadConfig, pathsForLang } = require('../lib/config');
const { parseBlocks } = require('../lib/po');

const cfg = loadConfig();

for (const lang of cfg.languages) {
  const paths = pathsForLang(cfg, lang);
  if (!fs.existsSync(paths.po)) {
    console.log(`${lang.id}: PO missing`);
    continue;
  }
  const untranslated = parseBlocks(fs.readFileSync(paths.po, 'utf8'))
    .filter((b) => b.msgstr === b.msgid)
    .map((b) => b.msgid);
  fs.writeFileSync(paths.untranslated, JSON.stringify(untranslated, null, 2));
  console.log(`${lang.locale}: ${untranslated.length} untranslated → ${paths.untranslated}`);
}
