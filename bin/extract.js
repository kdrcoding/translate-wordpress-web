#!/usr/bin/env node
'use strict';

/**
 * Find PHP __() strings missing from the reference .po file.
 * Usage: node bin/extract.js [reference-po-locale-id]
 * Default reference: first language in config.
 */
const fs = require('fs');
const path = require('path');
const { loadConfig, langById, pathsForLang } = require('../lib/config');
const { getAllMsgids } = require('../lib/po');

const refId = process.argv[2] || '';
const cfg = loadConfig();
const lang = refId ? langById(cfg, refId) : cfg.languages[0];
const paths = pathsForLang(cfg, lang);

const fnRe =
  /(?:__|_e|esc_html__|esc_html_e|esc_attr__|esc_attr_e|_x|_n)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;

const skipDirs = new Set(['node_modules', 'vendor', '.git', 'state']);
const found = new Map();

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith('.php')) {
      const src = fs.readFileSync(p, 'utf8');
      let m;
      while ((m = fnRe.exec(src)) !== null) {
        const id = m[2]
          .replace(/\\'/g, "'")
          .replace(/\\"/g, '"')
          .replace(/\\n/g, '\n');
        if (!found.has(id)) found.set(id, new Set());
        found.get(id).add(path.relative(cfg.projectRoot, p));
      }
    }
  }
}

walk(cfg.projectRoot);

const existing = fs.existsSync(paths.po)
  ? getAllMsgids(paths.po)
  : new Set();

const missing = [...found.keys()].filter((id) => !existing.has(id)).sort();
const outPath = path.join(cfg.stateDir, 'missing-msgids.json');

if (!fs.existsSync(cfg.stateDir)) fs.mkdirSync(cfg.stateDir, { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(missing, null, 2));

console.log(`PHP strings: ${found.size}`);
console.log(`In ${lang.poFile}: ${existing.size}`);
console.log(`Missing: ${missing.length} → ${outPath}`);
