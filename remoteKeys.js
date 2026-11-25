// Give the official video and search pages D-pad navigation. Leave account and challenge pages to the website.
function enableRemoteKeys() {
  if (!['www.bilibili.com', 'search.bilibili.com', 'player.bilibili.com'].includes(location.hostname)) return;
  if (window.__biliTvKeys) return;
  window.__biliTvKeys = true;
  function reportPlayback(event) {
    const video = event.target;
    if (video.tagName !== 'VIDEO' || video.paused || video.currentTime < 2 || video.readyState < 2) return;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage('video-playing');
      document.removeEventListener('timeupdate', reportPlayback, true);
    }
  }
  document.addEventListener('timeupdate', reportPlayback, true);
  const playable = () => Array.from(document.querySelectorAll('video')).find(v => v.getBoundingClientRect().width > 10);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || document.querySelector('input:focus,textarea:focus,[contenteditable=true]:focus')) return;
    if (!document.querySelector('a[href*="/video/"], video')) return;
    const video = playable();
    if (video && (event.key === 'MediaPlayPause' || (location.hostname === 'player.bilibili.com' && event.key === 'Enter' && !document.activeElement?.matches('a,button,input')))) {
      event.preventDefault();
      if (video.paused) video.play().catch(() => video.controls = true); else video.pause();
      return;
    }
    const keys = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const dir = keys[event.key];
    if (!dir) return;
    const origin = document.activeElement?.getBoundingClientRect();
    const hasOrigin = document.activeElement && document.activeElement !== document.body && origin?.width > 0;
    const x = hasOrigin ? origin.x + origin.width / 2 : 0;
    const y = hasOrigin ? origin.y + origin.height / 2 : 0;
    let best, score = Infinity;
    for (const candidate of document.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"],video[controls]')) {
      if (candidate === document.activeElement) continue;
      const r = candidate.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.left >= innerWidth || r.top >= innerHeight + 220) continue;
      const dx = r.x + r.width/2 - x, dy = r.y + r.height/2 - y;
      const forward = dir[0]*dx + dir[1]*dy, sideways = Math.abs(dir[1]*dx - dir[0]*dy);
      if (hasOrigin && forward <= 2) continue;
      const distance = hasOrigin ? forward + 3*sideways : Math.hypot(dx,dy);
      if (distance < score) {score=distance; best=candidate;}
    }
    if (best) {
      event.preventDefault(); best.focus(); best.scrollIntoView({block:'nearest',inline:'nearest'});
      if (best.getAttribute('target') === '_blank') best.target = '_self';
      best.style.outline = '4px solid #ff81ae';
      best.addEventListener('blur', () => best.style.removeProperty('outline'), {once:true});
    }
  });
}
export const remoteKeys = '(' + enableRemoteKeys.toString() + ')(); true;';
