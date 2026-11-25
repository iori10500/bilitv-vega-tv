const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(file, 'utf8');
const notice = [read(path.join(root, 'LICENSE'))];
// Release Metro source map plus platform modules declared in manifest.toml.
const packages = [
  '@amazon-devices/kepler-compatibility-metro-config', '@amazon-devices/keplerscript-turbomodule-api',
  '@amazon-devices/react-native-kepler', '@amazon-devices/react-native-svg',
  '@amazon-devices/react-native-w3cmedia', '@amazon-devices/react-native-cookies__cookies',
  '@amazon-devices/react-native-async-storage__async-storage', '@babel/runtime',
  '@react-native/metro-config/node_modules/@react-native/js-polyfills', '@xmldom/xmldom',
  'base-64', 'base64-js', 'buffer', 'eventemitter3', 'events', 'ieee754',
  'invariant', 'mp4box', 'pako', 'qrcode-generator', 'react', 'react-native'
];
for (const pkg of packages) {
  const dir = path.join(root, 'node_modules', pkg);
  const meta = JSON.parse(read(path.join(dir, 'package.json')));
  notice.push(meta.name + ' ' + meta.version);
  const texts = fs.readdirSync(dir).filter(name => /^(license|copying|third.party.(notices|licenses))/i.test(name));
  if (meta.name === '@react-native/js-polyfills') {
    notice.push(read(path.join(root, 'node_modules/react-native/LICENSE')));
  } else if (pkg === 'qrcode-generator') {
    const license = read(path.join(dir, 'dist/qrcode.js')).split('var qrcode =')[0];
    notice.push(license, read(path.join(root, 'LICENSE')).slice(read(path.join(root, 'LICENSE')).indexOf('Permission is hereby granted')));
  } else if (!texts.length) {
    throw new Error('Missing source license for ' + meta.name);
  }
  for (const name of texts) notice.push(read(path.join(dir, name)));
  if (pkg === 'pako') notice.push(read(path.join(dir, 'lib/zlib/inflate.js')).split('const adler32')[0]);
}
fs.writeFileSync(path.join(root, 'assets/raw/Dependency-notices.txt'), notice.join('\n\n') + '\n');
