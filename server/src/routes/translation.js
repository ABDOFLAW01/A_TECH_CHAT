const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { founderEmail } = require('../config');

const MAX_TEXT_BYTES = 500;
const MAX_BATCH_SIZE = 25;
const CACHE_LIMIT = 2000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map();
const languageCodePattern = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;

const translationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'طلبات ترجمة كثيرة. حاول مرة أخرى لاحقاً.' },
});

function cacheKey(text, sourceLanguage, targetLanguage) {
  return crypto
    .createHash('sha256')
    .update(`${sourceLanguage}\0${targetLanguage}\0${text}`)
    .digest('hex');
}

function getCached(store, key, now) {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    store.delete(key);
    return null;
  }
  store.delete(key);
  store.set(key, entry);
  return entry.value;
}

function setCached(store, key, value, now) {
  store.delete(key);
  store.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  if (store.size > CACHE_LIMIT) {
    store.delete(store.keys().next().value);
  }
}

async function requestTranslation({ text, sourceLanguage, targetLanguage, fetchImpl, email }) {
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', text);
  url.searchParams.set('langpair', `${sourceLanguage}|${targetLanguage}`);
  url.searchParams.set('de', email);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (response.status === 429) {
      const error = new Error('وصلت خدمة الترجمة إلى حد الاستخدام مؤقتاً.');
      error.status = 429;
      throw error;
    }
    if (!response.ok) {
      const error = new Error('تعذر الاتصال بخدمة الترجمة.');
      error.status = 502;
      throw error;
    }
    const payload = await response.json();
    const responseStatus = Number(payload.responseStatus);
    if (payload.quotaFinished || responseStatus === 429) {
      const error = new Error('انتهت حصة الترجمة اليومية. حاول غداً.');
      error.status = 429;
      throw error;
    }
    if (responseStatus !== 200 || typeof payload.responseData?.translatedText !== 'string') {
      const error = new Error('لا تتوفر ترجمة لهذا الزوج اللغوي حالياً.');
      error.status = 422;
      throw error;
    }
    return {
      translatedText: payload.responseData.translatedText,
      detectedLanguage: payload.responseData.detectedLanguage || null,
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('انتهت مهلة الاتصال بخدمة الترجمة.');
      timeoutError.status = 504;
      throw timeoutError;
    }
    if (error.status) throw error;
    const networkError = new Error('تعذر الوصول إلى خدمة الترجمة.');
    networkError.status = 503;
    throw networkError;
  } finally {
    clearTimeout(timeout);
  }
}

function createTranslationRouter({
  fetchImpl = global.fetch,
  email = founderEmail,
  cacheStore = cache,
  now = Date.now,
} = {}) {
  const router = express.Router();

  router.post('/api/translate', translationLimiter, async (req, res) => {
    const targetLanguage = String(req.body.targetLanguage || '').trim();
    const rawItems = Array.isArray(req.body.items)
      ? req.body.items
      : [{ id: null, text: req.body.text, sourceLanguage: req.body.sourceLanguage }];

    if (!languageCodePattern.test(targetLanguage) || rawItems.length < 1 || rawItems.length > MAX_BATCH_SIZE) {
      return res.status(400).json({ error: 'إعدادات الترجمة غير صالحة.' });
    }

    const items = [];
    for (const rawItem of rawItems) {
      const text = typeof rawItem?.text === 'string' ? rawItem.text.trim() : '';
      const sourceLanguage = String(rawItem?.sourceLanguage || 'autodetect').trim();
      if (!text || Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES ||
          (sourceLanguage !== 'autodetect' && !languageCodePattern.test(sourceLanguage))) {
        return res.status(400).json({ error: 'النص أو رمز اللغة غير صالح؛ الحد الأقصى للنص 500 بايت.' });
      }
      items.push({
        id: rawItem.id ?? null,
        text,
        sourceLanguage,
      });
    }

    try {
      const results = [];
      for (let index = 0; index < items.length; index += 3) {
        const batch = await Promise.all(items.slice(index, index + 3).map(async (item) => {
          if (item.sourceLanguage.toLowerCase() === targetLanguage.toLowerCase()) {
            return { id: item.id, translatedText: item.text, detectedLanguage: item.sourceLanguage };
          }
          const key = cacheKey(item.text, item.sourceLanguage, targetLanguage);
          const cached = getCached(cacheStore, key, now());
          if (cached) return { id: item.id, ...cached };
          const translated = await requestTranslation({
            ...item,
            targetLanguage,
            fetchImpl,
            email,
          });
          setCached(cacheStore, key, translated, now());
          return { id: item.id, ...translated };
        }));
        results.push(...batch);
      }
      res.json({ translations: results });
    } catch (error) {
      res.status(error.status || 502).json({ error: error.message || 'تعذر إكمال الترجمة.' });
    }
  });

  return router;
}

module.exports = {
  createTranslationRouter,
};
