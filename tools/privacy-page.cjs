const fs = require('node:fs');
const path = require('node:path');
const directory = path.resolve(__dirname, '../docs');
const privacy = require(path.join(directory, 'privacy.json'));
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const sections = Object.entries(privacy).map(([lang, policy]) =>
  '<section lang="' + lang + '" id="' + lang + '"><h2>' + escape(policy.title) + '</h2>' +
  policy.sections.map(([heading, body]) => '<h3>' + escape(heading) + '</h3><p>' + escape(body) + '</p>').join('\n') +
  '</section>').join('\n');
fs.writeFileSync(path.join(directory, 'privacy.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BiliTV Community · Privacy</title><style>body{font:17px/1.65 system-ui,sans-serif;max-width:46rem;margin:auto;padding:2rem 1rem;color:#19253a}nav a{margin-right:1rem}h2{padding-top:1.2rem;border-top:1px solid #ccd4d9}h3{margin-bottom:.3rem}p{margin-top:0}</style>
<h1>BiliTV Community</h1><nav><a href="#zh">中文</a><a href="#en">English</a><a href="#es">Español</a></nav>
${sections}</html>\n`);
