

var SERVER_NAME = 'Linux/3.0.0, UPnP/1.0, Platinum/1.0.5.13';

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatHttpDate(date) {
  return new Date(date || Date.now()).toUTCString();
}

function createDeviceProfile(options) {
  options = options || {};
  return {
    uuid: options.uuid,
    ip: options.ip || '127.0.0.1',
    httpPort: options.httpPort || 9958,
    friendlyName: options.friendlyName || 'BiliTV · Fire TV',
    manufacturer: 'BiliTV',
    manufacturerURL: 'https://github.com/asdf17128/bili-webos',
    modelDescription: 'BiliTV for Vega OS',
    modelName: 'Fire TV Stick 4K Select',
    modelNumber: '1024',
    modelURL: 'https://github.com/asdf17128/bili-webos',
    serialNumber: '1024',
    brandName: 'ATV',
    hostVersion: '25',
    ottVersion: '105500',
    channelName: 'master',
    capability: '255',
    serverName: SERVER_NAME,
  };
}

function getLocation(profile) {
  return 'http://' + profile.ip + ':' + profile.httpPort + '/description.xml';
}

function renderDescriptionXml(profile) {
  return [
    '<root xmlns:dlna="urn:schemas-dlna-org:device-1-0" xmlns="urn:schemas-upnp-org:device-1-0">',
    '<specVersion><major>1</major><minor>0</minor></specVersion>',
    '<device>',
    '<deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType>',
    '<UDN>uuid:' + xmlEscape(profile.uuid) + '</UDN>',
    '<friendlyName>' + xmlEscape(profile.friendlyName) + '</friendlyName>',
    '<manufacturer>' + xmlEscape(profile.manufacturer) + '</manufacturer>',
    '<manufacturerURL>' + xmlEscape(profile.manufacturerURL) + '</manufacturerURL>',
    '<modelDescription>' + xmlEscape(profile.modelDescription) + '</modelDescription>',
    '<modelName>' + xmlEscape(profile.modelName) + '</modelName>',
    '<modelNumber>' + xmlEscape(profile.modelNumber) + '</modelNumber>',
    '<modelURL>' + xmlEscape(profile.modelURL) + '</modelURL>',
    '<serialNumber>' + xmlEscape(profile.serialNumber) + '</serialNumber>',
    '<X_brandName>' + xmlEscape(profile.brandName) + '</X_brandName>',
    '<hostVersion>' + xmlEscape(profile.hostVersion) + '</hostVersion>',
    '<ottVersion>' + xmlEscape(profile.ottVersion) + '</ottVersion>',
    '<channelName>' + xmlEscape(profile.channelName) + '</channelName>',
    '<capability>' + xmlEscape(profile.capability) + '</capability>',
    '<dlna:X_DLNADOC xmlns:dlna="urn:schemas-dlna-org:device-1-0">DMR-1.50</dlna:X_DLNADOC>',
    '<dlna:X_DLNACAP xmlns:dlna="urn:schemas-dlna-org:device-1-0">playcontainer-1-0</dlna:X_DLNACAP>',
    '<serviceList>',
    '<service>',
    '<serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>',
    '<serviceId>urn:upnp-org:serviceId:AVTransport</serviceId>',
    '<controlURL>AVTransport/action</controlURL>',
    '<eventSubURL>AVTransport/event</eventSubURL>',
    '<SCPDURL>dlna/AVTransport.xml</SCPDURL>',
    '</service>',
    '<service>',
    '<serviceType>urn:app-bilibili-com:service:NirvanaControl:3</serviceType>',
    '<serviceId>urn:app-bilibili-com:serviceId:NirvanaControl</serviceId>',
    '<controlURL>NirvanaControl/action</controlURL>',
    '<eventSubURL>NirvanaControl/event</eventSubURL>',
    '<SCPDURL>dlna/NirvanaControl.xml</SCPDURL>',
    '</service>',
    '</serviceList>',
    '</device>',
    '</root>'
  ].join('');
}

function renderAvTransportScpd() {
  return [
    '<?xml version="1.0"?>',
    '<scpd xmlns="urn:schemas-upnp-org:service-1-0">',
    '<specVersion><major>1</major><minor>0</minor></specVersion>',
    '<actionList>',
    ...['SetAVTransportURI','GetPositionInfo','GetTransportInfo','GetMediaInfo'].map(name=>'<action><name>'+name+'</name></action>'),
    '<action><name>Play</name></action>',
    '<action><name>Pause</name></action>',
    '<action><name>Stop</name></action>',
    '<action><name>Seek</name></action>',
    '</actionList>',
    '</scpd>'
  ].join('');
}

function renderNirvanaScpd() {
  const fields = ['PackageName', 'FriendlyName'];
  const args = fields.map(name => '<argument><name>' + name + '</name><direction>out</direction><relatedStateVariable>A_ARG_TYPE_' + name + '</relatedStateVariable></argument>');
  const states = fields.map(name => '<stateVariable sendEvents="no"><name>A_ARG_TYPE_' + name + '</name><dataType>string</dataType></stateVariable>');
  return '<?xml version="1.0"?>' +
    '<scpd xmlns="urn:schemas-upnp-org:service-1-0"><specVersion><major>1</major><minor>0</minor></specVersion>' +
    '<actionList><action><name>GetAppInfo</name><argumentList>' + args.join('') + '</argumentList></action></actionList>' +
    '<serviceStateTable>' + states.join('') + '</serviceStateTable></scpd>';
}

function buildNotify(profile, nt, usn) {
  return [
    'NOTIFY * HTTP/1.1',
    'HOST: 239.255.255.250:1900',
    'LOCATION: ' + getLocation(profile),
    'CACHE-CONTROL: max-age=30',
    'SERVER: ' + profile.serverName,
    'NTS: ssdp:alive',
    'USN: ' + usn,
    'NT: ' + nt,
    '',
    ''
  ].join('\r\n');
}

function discoveryTargets(profile) {
  return [
    'upnp:rootdevice',
    'uuid:' + profile.uuid,
    'urn:schemas-upnp-org:device:MediaRenderer:1',
    'urn:schemas-upnp-org:service:AVTransport:1',
    'urn:app-bilibili-com:service:NirvanaControl:3',
  ];
}

function serviceIdentifier(profile, target) {
  const udn = 'uuid:' + profile.uuid;
  return target === udn ? udn : udn + '::' + target;
}

function getSsdpNotifyPackets(profile) {
  return discoveryTargets(profile).map(target => buildNotify(profile, target, serviceIdentifier(profile, target)));
}

function getSsdpSearchResponses(profile, st) {
  const requested = String(st || '').trim().toLowerCase();
  const targets = discoveryTargets(profile).flatMap(target => {
    const canonical = target.toLowerCase();
    if (requested === 'ssdp:all' || requested === canonical) return [target];
    // UPnP devices answer a query for an earlier version of an advertised type.
    const match = /^(urn:.+:)([1-9][0-9]*)$/.exec(requested);
    if (match && canonical.startsWith(match[1]) && Number(match[2]) < Number(canonical.slice(match[1].length))) {
      return [target.slice(0, target.lastIndexOf(':') + 1) + match[2]];
    }
    return [];
  });
  return targets.map(target => [
    'HTTP/1.1 200 OK',
    'LOCATION: ' + getLocation(profile),
    'CACHE-CONTROL: max-age=30',
    'SERVER: ' + profile.serverName,
    'EXT:',
    'USN: ' + serviceIdentifier(profile, target),
    'ST: ' + target,
    'DATE: ' + formatHttpDate(),
    '',
    ''
  ].join('\r\n'));
}

module.exports = {
  createDeviceProfile: createDeviceProfile,
  renderDescriptionXml: renderDescriptionXml,
  renderAvTransportScpd: renderAvTransportScpd,
  renderNirvanaScpd: renderNirvanaScpd,
  getSsdpNotifyPackets: getSsdpNotifyPackets,
  getSsdpSearchResponses,
  getLocation: getLocation,
};
