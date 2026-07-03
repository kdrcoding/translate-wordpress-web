'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function loadConfig() {
  const configPath = path.join(ROOT, 'config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      'Missing config.json — run: powershell -File setup.ps1'
    );
  }
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const projectRoot = path.resolve(ROOT, cfg.projectRoot || '..');
  const languagesDir = path.join(projectRoot, cfg.languagesDir || 'languages');
  const stateDir = path.join(ROOT, cfg.stateDir || 'state');
  const textDomain = cfg.textDomain || 'your-theme';

  const translate = {
    delayMs: 1200,
    fastDelayMs: 400,
    fastConcurrency: 3,
    turboConcurrency: 6,
    concurrency: 1,
    maxRetries: 4,
    providers: ['mymemory', 'libre', 'google'],
    email: '',
    googleCooldownMs: 15000,
    myMemoryCooldownMs: 3000,
    libreCooldownMs: 2000,
    deeplCooldownMs: 1000,
    libreUrl: 'https://libretranslate.com',
    libreApiKey: '',
    deeplApiKey: '',
    ...(cfg.translate || {}),
  };

  const languages = (cfg.languages || []).map((lang) => ({
    id: lang.id,
    locale: lang.locale,
    myMemoryCode: lang.myMemoryCode || lang.id,
    poFile: lang.poFile || `${lang.locale}.po`,
    moFile: lang.moFile || `${lang.locale}.mo`,
    domainMoFile: lang.domainMoFile || `${textDomain}-${lang.locale}.mo`,
  }));

  if (!languages.length) {
    throw new Error('config.json: add at least one entry under "languages"');
  }

  return {
    projectRoot,
    languagesDir,
    stateDir,
    textDomain,
    translate,
    catalogPath: path.join(ROOT, cfg.catalogFile || 'catalog.json'),
    languages,
  };
}

function langById(cfg, id) {
  const lang = cfg.languages.find((l) => l.id === id);
  if (!lang) {
    const ids = cfg.languages.map((l) => l.id).join(', ');
    throw new Error(`Unknown language "${id}". Configured: ${ids}`);
  }
  return lang;
}

function ensureStateDir(cfg) {
  if (!fs.existsSync(cfg.stateDir)) {
    fs.mkdirSync(cfg.stateDir, { recursive: true });
  }
}

function pathsForLang(cfg, lang) {
  ensureStateDir(cfg);
  return {
    po: path.join(cfg.languagesDir, lang.poFile),
    mo: path.join(cfg.languagesDir, lang.moFile),
    domainMo: path.join(cfg.languagesDir, lang.domainMoFile),
    progress: path.join(cfg.stateDir, `progress-${lang.id}.json`),
    failed: path.join(cfg.stateDir, `failed-${lang.id}.json`),
    untranslated: path.join(cfg.stateDir, `untranslated-${lang.id}.json`),
  };
}

module.exports = { loadConfig, langById, pathsForLang, ensureStateDir, ROOT };
