const fs = require('node:fs');
const path = require('node:path');

if (process.argv.length !== 3) {
  throw new Error('Usage: npm run prepare-player -- /path/to/shaka-rel');
}
const source = path.resolve(process.argv[2]);
const target = path.resolve(__dirname, '../src/media');
const polyfills = ['DOMParser', 'Document', 'Element', 'Misc', 'TextDecoder', 'W3CMedia'];
const files = polyfills.map(name => [
  path.join(source, 'src/polyfills', name + 'Polyfill.ts'),
  path.join(target, 'polyfills', name + 'Polyfill.ts')
]);
files.push([path.join(source, 'scripts/shaka-player/dist/shaka-player.compiled.js'),
            path.join(target, 'shaka.js')]);
for (const [from] of files) fs.accessSync(from, fs.constants.R_OK);
fs.mkdirSync(path.join(target, 'polyfills'), {recursive: true});
for (const [from, to] of files) fs.copyFileSync(from, to);
console.log('Vega player and six platform polyfills imported locally.');
