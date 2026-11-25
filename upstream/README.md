Ported from BiliTV (bili-webos) v2.6.1, commit 253d62a3ec9cf0bf0985e2118d9c34700ac12219.
https://github.com/asdf17128/bili-webos/tree/v2.6.1

wbi.js is the upstream Web API signing implementation. The catalog requests, progressive player request, QR login states and Chinese card formatting are adapted from app/src/api/client.js, app/src/pages/LoginPage.jsx and app/src/utils/format.js. Vega renders the TV screens using React Native and plays the selected stream with its W3C media module. See LICENSE for the upstream MIT license.

The upstream service in service/com.biliwebos.app.service also supplied cast device profile, session, control and protocol logic adapted in cast/. The Vega-specific transport lives in native/Cast.cpp.
