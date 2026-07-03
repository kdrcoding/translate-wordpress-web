'use strict';

const fs = require('fs');

function poEscape(str) {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function parseBlocks(content) {
  const blocks = [];
  for (const bl of content.split(/\n\n+/)) {
    let msgid = '';
    let msgstr = '';
    let mode = '';
    for (const line of bl.split('\n')) {
      if (line.startsWith('msgid ')) {
        mode = 'id';
        const v = line.slice(6).trim();
        msgid = v === '""' ? '' : JSON.parse(v);
      } else if (line.startsWith('msgstr ')) {
        mode = 'st';
        const v = line.slice(7).trim();
        msgstr = v === '""' ? '' : JSON.parse(v);
      } else if (mode === 'id' && line.startsWith('"')) {
        msgid += JSON.parse(line);
      } else if (mode === 'st' && line.startsWith('"')) {
        msgstr += JSON.parse(line);
      }
    }
    if (msgid) blocks.push({ msgid, msgstr });
  }
  return blocks;
}

function getUntranslated(poPath, progress = {}) {
  const blocks = parseBlocks(fs.readFileSync(poPath, 'utf8'));
  return blocks
    .filter((b) => b.msgstr === b.msgid)
    .filter((b) => {
      const cached = progress[b.msgid];
      return !(cached && cached !== b.msgid);
    })
    .map((b) => b.msgid);
}

function getAllMsgids(poPath) {
  return new Set(parseBlocks(fs.readFileSync(poPath, 'utf8')).map((b) => b.msgid));
}

function audit(poPath) {
  const blocks = parseBlocks(fs.readFileSync(poPath, 'utf8'));
  let same = 0;
  let trans = 0;
  for (const b of blocks) {
    if (b.msgstr === b.msgid) same++;
    else trans++;
  }
  return { same, trans, total: same + trans };
}

function patchOne(poPath, msgid, msgstr) {
  let body = fs.readFileSync(poPath, 'utf8');
  const escapedId = poEscape(msgid);
  const escapedStr = poEscape(msgstr);
  const re = new RegExp(
    `(msgid "${escapedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\nmsgstr ")(?:[^"\\\\]|\\\\.)*(")`,
    'g'
  );
  const next = body.replace(re, (m, p1, p2) => p1 + escapedStr + p2);
  if (next === body) return false;
  fs.writeFileSync(poPath, next, 'utf8');
  return true;
}

const LOCALE_META = {
  es_ES: {
    language: 'es_ES',
    team: 'Spanish',
    pluralForms: 'nplurals=2; plural=(n != 1);',
  },
  ru_RU: {
    language: 'ru_RU',
    team: 'Russian',
    pluralForms:
      'nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2);',
  },
  it_IT: {
    language: 'it_IT',
    team: 'Italian',
    pluralForms: 'nplurals=2; plural=(n != 1);',
  },
  de_DE: {
    language: 'de_DE',
    team: 'German',
    pluralForms: 'nplurals=2; plural=(n != 1);',
  },
  fr_FR: {
    language: 'fr_FR',
    team: 'French',
    pluralForms: 'nplurals=2; plural=(n > 1);',
  },
  pt_BR: {
    language: 'pt_BR',
    team: 'Portuguese (Brazil)',
    pluralForms: 'nplurals=2; plural=(n > 1);',
  },
};

function localeMeta(locale) {
  if (LOCALE_META[locale]) return LOCALE_META[locale];
  const base = locale.split('_')[0];
  return {
    language: locale,
    team: locale,
    pluralForms: 'nplurals=2; plural=(n != 1);',
  };
}

function poHeader(locale, textDomain) {
  const meta = localeMeta(locale);
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, '+0000');
  return (
    `#\nmsgid ""\nmsgstr ""\n` +
    `"Project-Id-Version: ${textDomain}\\n"\n` +
    `"POT-Creation-Date: ${now}\\n"\n` +
    `"PO-Revision-Date: ${now}\\n"\n` +
    `"Language: ${meta.language}\\n"\n` +
    `"Language-Team: ${meta.team}\\n"\n` +
    `"MIME-Version: 1.0\\n"\n` +
    `"Content-Type: text/plain; charset=UTF-8\\n"\n` +
    `"Content-Transfer-Encoding: 8bit\\n"\n` +
    `"Plural-Forms: ${meta.pluralForms}\\n"\n` +
    `"X-Generator: wp-po-translate\\n"\n\n`
  );
}

function formatPoEntry(msgid, msgstr, ref) {
  const refLine = ref ? `#: ${ref}\n` : '#: theme (wp-po-translate)\n';
  if (msgid.includes('\n')) {
    let out = refLine + 'msgid ""\n';
    for (const part of msgid.split('\n')) {
      out += `"${poEscape(part)}\\n"\n`;
    }
    out += 'msgstr ""\n';
    for (const part of msgstr.split('\n')) {
      out += `"${poEscape(part)}\\n"\n`;
    }
    return out + '\n';
  }
  return `${refLine}msgid "${poEscape(msgid)}"\nmsgstr "${poEscape(msgstr)}"\n\n`;
}

function writePo(locale, blocks, textDomain) {
  let body = poHeader(locale, textDomain);
  for (const b of blocks) {
    if (!b.msgid) continue;
    body += formatPoEntry(b.msgid, b.msgstr, b.ref);
  }
  return body;
}

/** Clone msgids from a reference .po; msgstr starts equal to msgid (needs translation). */
function bootstrapFromReference(refPoPath, destPoPath, locale, textDomain) {
  const blocks = parseBlocks(fs.readFileSync(refPoPath, 'utf8'))
    .filter((b) => b.msgid)
    .map((b) => ({ msgid: b.msgid, msgstr: b.msgid }));
  fs.writeFileSync(destPoPath, writePo(locale, blocks, textDomain), 'utf8');
  return blocks.length;
}

function isLikelyProperNoun(text) {
  if (text.length <= 3) return true;
  if (
    /^(Facebook|Google|Instagram|Telegram|WhatsApp|Stripe|TeamViewer|AnyDesk|CarPlay|Android|Windows|Mac|Boot Camp|ENET|K\+DCAN|ESys|PSdZData|OEM|VIN|FAQ|PT|PDF|XML|SSH|FSC|NCD|MGU|NBT|EVO|DCT|PDC|VIM|iDrive)$/i.test(
      text.trim()
    )
  ) {
    return true;
  }
  if (/^[A-Z0-9+&().,\-–—/\\:*\s]{2,40}$/.test(text) && text === text.toUpperCase()) {
    return true;
  }
  return false;
}

module.exports = {
  poEscape,
  parseBlocks,
  getUntranslated,
  getAllMsgids,
  audit,
  patchOne,
  isLikelyProperNoun,
  localeMeta,
  poHeader,
  formatPoEntry,
  writePo,
  bootstrapFromReference,
};
