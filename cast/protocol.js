const {fromURI,shape,formatOf}=require('./metadata');
const {Buffer}=require('buffer');
const deviceProfile=require('./deviceProfile');
const nvaSession=require('./nvaSession');
function CastLanServer(profile,controller,onFrame){Object.assign(this,{profile,controller,onFrame,nextSessionId:1});}
function parseHeaders(raw) {
  var lines = raw.split('\r\n');
  var requestLine = lines.shift() || '';
  var parts = requestLine.split(' ');
  var headers = {};
  lines.forEach(function (line) {
    if (!line) return;
    var idx = line.indexOf(':');
    if (idx <= 0) return;
    headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  });
  return {
    method: parts[0] || '',
    path: parts[1] || '/',
    version: parts[2] || 'HTTP/1.1',
    headers: headers,
  };
}

// Minimal XML entity unescape (SOAP payloads escape the URI and metadata).
function xmlUnescape(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&amp;/g, '&');
}

// Extract the DLNA action + arguments from a SOAP POST. Regex-based on
// purpose: Node 8, no XML parser dependency, and senders' envelopes vary.
function parseSoapAction(request, body) {
  var action = '';
  var sa = request.headers.soapaction || '';
  var m = sa.match(/#(\w+)/);
  if (m) action = m[1];
  if (!action) {
    m = body.match(/<u:(\w+)[\s>]/);
    if (m) action = m[1];
  }
  var out = { action: action, uri: '', title: '' };
  m = body.match(/<CurrentURI>([\s\S]*?)<\/CurrentURI>/i);
  if (m) out.uri = xmlUnescape(m[1]).trim();
  m = body.match(/<CurrentURIMetaData>([\s\S]*?)<\/CurrentURIMetaData>/i);
  if (m) {
    var meta = xmlUnescape(m[1]);
    const mime=meta.match(/protocolInfo=["'][^"']*?:[^"']*?:([^:"']+)/i)?.[1]||'';
    const resources=Array.from(meta.matchAll(/<res(?:\s[^>]*)?>([\s\S]*?)<\/res>/gi),v=>xmlUnescape(v[1]));
    const identified=[out.uri,...resources].find(uri=>fromURI(uri));
    if(identified)out.uri=identified;
    else if(!out.uri || !/^https?:/i.test(out.uri))out.uri=resources.find(u=>/^https?:/i.test(u))||out.uri;

    out.format=formatOf(out.uri,mime);
    var t = meta.match(/<dc:title>([\s\S]*?)<\/dc:title>/i);
    if (t) out.title = xmlUnescape(t[1]).trim();
  }
  return out;
}

function soapFault() {
  return '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring></s:Fault></s:Body></s:Envelope>';
}

function httpResponse(statusCode, statusText, headers, body) {
  var lines = ['HTTP/1.1 ' + statusCode + ' ' + statusText];
  Object.keys(headers || {}).forEach(function (key) {
    lines.push(key + ': ' + headers[key]);
  });
  lines.push('', body || '');
  return lines.join('\r\n');
}

CastLanServer.prototype.routeRequest = function (socket, request, reqBody) {
  var path = request.path || '/';
  this.controller.trace('HTTP '+(/^(GET|POST|SETUP|RESTORE|SUBSCRIBE)$/.test(request.method)?request.method:'other')+' '+(path.match(/^\/(description\.xml|dlna\/\w+\.xml|projection|\w+\/action)$/)?.[1]||'other'));
  if (['SETUP','RESTORE'].includes(request.method) && path === '/projection') {
    // Hand the socket off to a long-lived NVA session, which keeps it alive
    // with its own 10s ping. Clear the short pre-request idle timeout so the
    // session isn't torn down during a quiet stretch of an active cast.
    try { socket.setTimeout(0); } catch (e) {}
    var session = new nvaSession.NvaSession(
      'session-' + (this.nextSessionId++),
      socket,
      this.onFrame,
      this.handleSessionClose.bind(this)
    );
    this.controller.attachSession(session);
    session.startPing();
    socket.write([
      'NVA/1.0 200 OK',
      'Session: ' + (request.headers.session || session.id),
      'NvaVersion: 1',
      'Connection: Keep-Alive',
      'UUID: ' + this.profile.uuid,
      'User-Agent: ' + this.profile.serverName.replace(',', ''),
      '',
      ''
    ].join('\r\n'));
    return;
  }

  var body = '';
  var status = 200;
  var statusText = 'OK';
  var headers = { 'Content-Type': 'text/plain; charset=utf-8', 'Connection': 'close' };

  if (request.method === 'GET' && path === '/description.xml') {
    body = deviceProfile.renderDescriptionXml(this.profile);
    headers['Content-Type'] = 'text/xml; charset=utf-8';
  } else if (request.method === 'GET' && path === '/dlna/AVTransport.xml') {
    body = deviceProfile.renderAvTransportScpd();
    headers['Content-Type'] = 'text/xml; charset=utf-8';
  } else if (request.method === 'GET' && path === '/dlna/NirvanaControl.xml') {
    body = deviceProfile.renderNirvanaScpd();
    headers['Content-Type'] = 'text/xml; charset=utf-8';
  } else if (request.method === 'POST' && path === '/AVTransport/action') {
    // Real DLNA control (Huya/generic senders). Parse the SOAP action and
    // answer a proper envelope — an empty 200 here read as "cast failed" on
    // every sender (owner report, 2026-07-11).
    var soap = parseSoapAction(request, reqBody || '');
    this.controller.trace('SOAP '+(/^[A-Za-z]{1,35}$/.test(soap.action)?soap.action:'other'));
    soap.peer=socket.address;
    if(soap.action==='SetAVTransportURI')this.controller.trace('source '+shape(soap.uri,soap.peer));
    const time = (reqBody || '').match(/<Target>(\d+):(\d+):([\d.]+)<\/Target>/i);
    if(time) soap.positionSec = Number(time[1])*3600 + Number(time[2])*60 + Number(time[3]);
    body = this.controller.handleDlnaAction(soap.action, soap);
    headers['Content-Type'] = 'text/xml; charset="utf-8"';
    if (!body) { status = 500; statusText = 'Internal Server Error'; body = soapFault(); }
  } else if (request.method === 'POST' && path === '/NirvanaControl/action') {
    const action=parseSoapAction(request,reqBody||'').action;
    this.controller.trace('Nirvana '+(/^[A-Za-z]{1,35}$/.test(action)?action:'other'));
    if(action==='GetAppInfo'){
      body='<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:GetAppInfoResponse xmlns:u="urn:app-bilibili-com:service:NirvanaControl:3"><PackageName>com.iori.bilibilitv</PackageName><FriendlyName>BiliTV · Fire TV</FriendlyName></u:GetAppInfoResponse></s:Body></s:Envelope>';
      headers['Content-Type']='text/xml; charset="utf-8"';
    }else{status=500;statusText='Unsupported action';body=soapFault();}
  } else {
    status = 404;
    statusText = 'Not Found';
    body = 'Not Found';
  }

  headers['Content-Length'] = Buffer.byteLength(body);
  socket.end(httpResponse(status, statusText, headers, body));
};

CastLanServer.prototype.handleSessionClose = function (session) {
  this.controller.detachSession(session.id);
};


module.exports={CastLanServer,parseHeaders};
