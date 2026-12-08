import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const directory = new URL('../src/assets/i18n/', import.meta.url);
const flatten = (value, prefix = '') => Object.fromEntries(Object.entries(value).flatMap(([key, text]) => {
  const path = prefix ? `${prefix}.${key}` : key;
  if (typeof text === 'object' && text !== null && !Array.isArray(text)) {
    return Object.entries(flatten(text, path));
  }
  assert.equal(typeof text, 'string', `${path} must be a string`);
  assert.ok(text.trim(), `${path} must not be empty`);
  return [[path, text]];
}));
const load = name => flatten(JSON.parse(readFileSync(new URL(name, directory), 'utf8')));
const source = load('en.json');
const keys = Object.keys(source).sort();
const placeholders = text => [...text.matchAll(/{{\s*([^{}]*?)\s*}}/g)]
  .map(match => match[1].trim()).sort();
const sharedTerms = new Set([
  'navbar.appTitle', 'deckNames.FIBONACCI', 'deckNames.MODIFIED_FIBONACCI',
  'ongoingGame.page-title', 'playerName-form.username-placeholder', 'footer.github', 'footer.dockerhub', 'footer.license'
]);
const files = readdirSync(directory).filter(name => name.endsWith('.json')).sort();

for (const file of files) {
  const translation = load(file);
  assert.deepEqual(Object.keys(translation).sort(), keys, `${file}: source keys differ`);
  for (const key of keys) {
    const text = translation[key];
    assert.deepEqual(placeholders(text), placeholders(source[key]), `${file}: ${key} placeholders differ`);
    if (file !== 'en.json' && !sharedTerms.has(key) && !/^{{buttons\.[^{}]+}}$/.test(source[key])) {
      assert.notEqual(text, source[key], `${file}: ${key} is still an English source string`);
    }
  }
}
console.log(`Validated ${files.length} languages, ${keys.length} keys each, including interpolation placeholders.`);
