'use strict';

const fs = require('fs');

function loadCatalog(catalogPath) {
  if (!fs.existsSync(catalogPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  } catch {
    return {};
  }
}

function saveCatalog(catalogPath, catalog) {
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
}

function lookup(catalog, langId, text) {
  const entry = catalog[text];
  if (!entry) return null;
  const tr = entry[langId] || entry[langId.split('_')[0]];
  return tr && tr !== text ? tr : null;
}

function remember(catalog, langId, text, translation) {
  if (!text || !translation || translation === text) return catalog;
  if (!catalog[text]) catalog[text] = {};
  catalog[text][langId] = translation;
  return catalog;
}

function importFromPo(catalog, poPath, langId) {
  const { parseBlocks } = require('./po');
  const blocks = parseBlocks(fs.readFileSync(poPath, 'utf8'));
  let added = 0;
  for (const b of blocks) {
    if (b.msgstr && b.msgstr !== b.msgid) {
      const before = catalog[b.msgid]?.[langId];
      remember(catalog, langId, b.msgid, b.msgstr);
      if (before !== b.msgstr) added++;
    }
  }
  return added;
}

module.exports = { loadCatalog, saveCatalog, lookup, remember, importFromPo };
