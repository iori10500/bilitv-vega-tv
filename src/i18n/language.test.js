const test = require('node:test');
const assert = require('node:assert/strict');
const {displayLanguage} = require('./language');

test('system language matches Fire TV regional variants and falls back to English', () => {
  for (const [locale, expected] of [
    ['en-GB', 'en'], ['zh-Hans-CN', 'zh'], ['zh_Hant_TW', 'zh'],
    ['es-MX', 'es'], ['ja-JP', 'en'], [undefined, 'en'],
  ]) {
    assert.equal(displayLanguage('system', locale), expected);
    assert.equal(displayLanguage(undefined, locale), expected);
  }
});

test('upgrading preserves saved language choices independently of the TV locale', () => {
  for (const language of ['zh', 'en', 'es']) {
    assert.equal(displayLanguage(language, 'en-US'), language);
    assert.equal(displayLanguage(language, 'zh-CN'), language);
  }
});
