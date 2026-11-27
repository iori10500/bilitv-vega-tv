const languages = ['zh', 'en', 'es'];

function displayLanguage(preference, locale) {
  if (languages.includes(preference)) return preference;
  const base = String(locale || '').toLowerCase().split(/[-_]/)[0];
  return languages.includes(base) ? base : 'en';
}

module.exports = {displayLanguage};
