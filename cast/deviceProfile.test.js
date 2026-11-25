const assert = require('node:assert/strict');
const test = require('node:test');
const { DOMParser } = require('@xmldom/xmldom');
const {
  createDeviceProfile, getSsdpNotifyPackets, getSsdpSearchResponses,
  renderDescriptionXml, renderNirvanaScpd,
} = require('./deviceProfile');

const profile = createDeviceProfile({uuid: 'B1A708DA830048AAAC630E5AB639721A', ip: '192.0.2.1'});
const service = 'urn:app-bilibili-com:service:NirvanaControl:3';

function headers(packet) {
  const lines = packet.split('\r\n').slice(1).filter(line => line.includes(':'));
  return Object.fromEntries(lines.map(line => {
    const end = line.indexOf(':');
    return [line.slice(0, end), line.slice(end + 1).trim()];
  }));
}

function xml(text) {
  return new DOMParser().parseFromString(text, 'application/xml');
}

test('generic and specific discovery identify the same advertised device and services', () => {
  const udn = xml(renderDescriptionXml(profile)).getElementsByTagName('UDN')[0].textContent;
  const expected = getSsdpNotifyPackets(profile).map(headers);
  const all = getSsdpSearchResponses(profile, 'ssdp:all').map(headers);
  assert.equal(all.length, 5);
  assert.ok(all.some(h => h.ST === service));
  for (const h of all) {
    assert.equal(h.USN, h.ST === udn ? udn : udn + '::' + h.ST);
    assert.equal(expected.find(n => n.NT === h.ST)?.USN, h.USN);
    assert.equal(headers(getSsdpSearchResponses(profile, h.ST)[0]).USN, h.USN);
  }
  assert.deepEqual(getSsdpSearchResponses(profile, 'uuid:other'), []);
  assert.deepEqual(getSsdpSearchResponses(profile, service.replace(':3', ':4')), []);
  const earlier = service.replace(':3', ':1');
  assert.equal(headers(getSsdpSearchResponses(profile, earlier)[0]).ST, earlier);
});

test('GetAppInfo declares its output arguments and corresponding state variables', () => {
  const doc = xml(renderNirvanaScpd());
  assert.equal(doc.documentElement.localName, 'scpd');
  const names = nodes => Array.from(nodes, n => n.getElementsByTagName('name')[0].textContent);
  const args = doc.getElementsByTagName('argument');
  assert.deepEqual(names(args), ['PackageName', 'FriendlyName']);
  assert.ok(Array.from(args).every(n => n.getElementsByTagName('direction')[0].textContent === 'out'));
  assert.deepEqual(names(doc.getElementsByTagName('stateVariable')), names(args).map(n => 'A_ARG_TYPE_' + n));
});
