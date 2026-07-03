'use strict';

const fs = require('fs');
const { loadCatalog, lookup, remember, saveCatalog } = require('./catalog');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function myMemoryChunk(text, targetCode, email) {
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', text);
  url.searchParams.set('langpair', `en|${targetCode}`);
  if (email) url.searchParams.set('de', email);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  if (data.responseStatus && data.responseStatus !== 200) {
    throw new Error(data.responseDetails || `MyMemory status ${data.responseStatus}`);
  }
  const out = data.responseData?.translatedText;
  if (!out) throw new Error('MyMemory empty response');
  if (/MYMEMORY WARNING/i.test(out)) throw new Error(out.slice(0, 120));
  return out;
}

async function myMemoryTranslate(text, targetCode, email) {
  const MAX = 480;
  if (text.length <= MAX) return myMemoryChunk(text, targetCode, email);

  const parts = text.match(/[^.!?]+[.!?]+|\S+/g) || [text];
  let chunk = '';
  let out = '';
  for (const part of parts) {
    if ((chunk + part).length > MAX && chunk) {
      out += await myMemoryChunk(chunk.trim(), targetCode, email);
      await sleep(400);
      chunk = part;
    } else {
      chunk += part;
    }
  }
  if (chunk.trim()) out += await myMemoryChunk(chunk.trim(), targetCode, email);
  return out;
}

async function googleTranslate(text, targetCode) {
  const { translate } = await import('@vitalets/google-translate-api');
  const res = await translate(text, { to: targetCode });
  return res.text;
}

async function libreTranslate(text, targetCode, libreUrl, apiKey) {
  const base = (libreUrl || 'https://libretranslate.com').replace(/\/$/, '');
  const body = {
    q: text,
    source: 'en',
    target: targetCode,
    format: 'text',
  };
  if (apiKey) body.api_key = apiKey;

  const res = await fetch(`${base}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`LibreTranslate HTTP ${res.status}`);
  const data = await res.json();
  if (!data.translatedText) throw new Error('LibreTranslate empty response');
  return data.translatedText;
}

async function deeplTranslate(text, targetCode, apiKey) {
  const [out] = await deeplTranslateBatch([text], targetCode, apiKey);
  return out;
}

async function deeplTranslateBatch(texts, targetCode, apiKey) {
  if (!apiKey) throw new Error('DeepL API key missing (set DEEPL_API_KEY or translate.deeplApiKey)');
  if (!texts.length) return [];
  const isFree = apiKey.endsWith(':fx');
  const host = isFree ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const deeplLang = targetCode.toUpperCase().replace('_', '-').split('-')[0];
  const params = new URLSearchParams();
  params.set('auth_key', apiKey);
  params.set('source_lang', 'EN');
  params.set('target_lang', deeplLang);
  for (const t of texts) params.append('text', t);

  const res = await fetch(`${host}/v2/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  if (!res.ok) throw new Error(`DeepL HTTP ${res.status}`);
  const data = await res.json();
  const out = (data.translations || []).map((t) => t.text);
  if (out.length !== texts.length) throw new Error('DeepL batch size mismatch');
  return out;
}

function buildProviderChain(options) {
  const {
    providers,
    myMemoryCode,
    email,
    googleCooldownMs,
    myMemoryCooldownMs,
    libreCooldownMs,
    deeplCooldownMs,
    libreUrl,
    libreApiKey,
    deeplApiKey,
  } = options;

  const chain = [];
  for (const p of providers) {
    if (p === 'mymemory') {
      chain.push({
        name: 'mymemory',
        fn: () => myMemoryTranslate(options.text, myMemoryCode, email),
        cooldown: myMemoryCooldownMs,
      });
    }
    if (p === 'libre') {
      chain.push({
        name: 'libre',
        fn: () => libreTranslate(options.text, myMemoryCode, libreUrl, libreApiKey),
        cooldown: libreCooldownMs,
      });
    }
    if (p === 'google') {
      chain.push({
        name: 'google',
        fn: () => googleTranslate(options.text, myMemoryCode),
        cooldown: googleCooldownMs,
      });
    }
    if (p === 'deepl') {
      chain.push({
        name: 'deepl',
        fn: () => deeplTranslate(options.text, myMemoryCode, deeplApiKey),
        cooldown: deeplCooldownMs,
      });
    }
  }
  return chain;
}

async function translateText(text, options) {
  const {
    langId,
    myMemoryCode,
    catalogPath,
    providers,
    maxRetries,
    email,
    googleCooldownMs,
    myMemoryCooldownMs,
    libreCooldownMs = 2000,
    deeplCooldownMs = 1000,
    libreUrl,
    libreApiKey,
    deeplApiKey,
    catalog,
  } = options;

  const cat = catalog || loadCatalog(catalogPath);
  const fromCatalog = lookup(cat, langId, text);
  if (fromCatalog) return fromCatalog;

  const chain = buildProviderChain({ ...options, text });

  let lastErr;
  for (const provider of chain) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const out = await provider.fn();
        if (catalogPath) {
          remember(cat, langId, text, out);
          saveCatalog(catalogPath, cat);
        }
        return out;
      } catch (e) {
        lastErr = e;
        const is429 = /429|Too Many|MYMEMORY WARNING|rate/i.test(String(e.message));
        const wait = provider.cooldown * attempt * (is429 ? 2 : 1);
        await sleep(wait);
      }
    }
  }
  throw lastErr || new Error('All providers failed');
}

module.exports = { sleep, translateText, deeplTranslateBatch, loadCatalog, lookup, remember, saveCatalog };
