const assert = require('node:assert/strict');
const express = require('express');
const { test } = require('node:test');
const { createTranslationRouter } = require('../src/routes/translation');

async function withTranslationServer(options, run) {
  const app = express();
  app.use(express.json());
  app.use(createTranslationRouter(options));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('translation proxy forwards langpair and contact email, then serves cached text', async () => {
  const cacheStore = new Map();
  const upstreamRequests = [];
  const fetchImpl = async (url) => {
    upstreamRequests.push(new URL(url));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'Hola', detectedLanguage: 'en' },
      }),
    };
  };

  await withTranslationServer({ fetchImpl, email: 'admin@example.com', cacheStore }, async (baseUrl) => {
    const body = { text: 'Hello', sourceLanguage: 'autodetect', targetLanguage: 'es' };
    const first = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), {
      translations: [{ id: null, translatedText: 'Hola', detectedLanguage: 'en' }],
    });

    const second = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(second.status, 200);
    assert.equal(upstreamRequests.length, 1);
    assert.equal(upstreamRequests[0].searchParams.get('langpair'), 'autodetect|es');
    assert.equal(upstreamRequests[0].searchParams.get('de'), 'admin@example.com');
  });
});

test('translation proxy rejects unsupported text size before calling MyMemory', async () => {
  let upstreamCalls = 0;
  await withTranslationServer({
    fetchImpl: async () => {
      upstreamCalls += 1;
      throw new Error('unexpected upstream call');
    },
    email: 'admin@example.com',
    cacheStore: new Map(),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: 'x'.repeat(501),
        sourceLanguage: 'en',
        targetLanguage: 'ar',
      }),
    });
    assert.equal(response.status, 400);
    assert.equal(upstreamCalls, 0);
  });
});

test('translation proxy reports upstream quota exhaustion', async () => {
  await withTranslationServer({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: '403',
        quotaFinished: true,
        responseData: { translatedText: '' },
      }),
    }),
    email: 'admin@example.com',
    cacheStore: new Map(),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', targetLanguage: 'ar' }),
    });
    assert.equal(response.status, 429);
  });
});
