// A lane stays reserved until its comment has crossed the viewport. Scheduling
// by source timestamp also gives a paused or sought video the same lane layout.
function createCommentSchedule(lanes, duration, filter) {
  const freeAt = Array(lanes).fill(-Infinity);
  const blocked = filter.split(/[,，]/).map(word => word.trim()).filter(Boolean);
  let entries = [];
  let lastLiveId = 0;

  function append(message, time, mode) {
    if (![1, 2, 3, 4, 5, 6].includes(mode) || blocked.some(word => message.text.includes(word))) return;
    let lane = mode === 4 ? lanes - 1 : 0;
    const step = mode === 4 ? -1 : 1;
    while (lane >= 0 && lane < lanes && freeAt[lane] > time) lane += step;
    if (lane < 0 || lane >= lanes) return;
    freeAt[lane] = time + duration;
    const key = message.id || [time, lane, message.text].join('|');
    entries.push({key, text: message.text, color: message.color || 'white', time, mode, lane,
      // Reserve a full em per code point so even CJK text clears the edge.
      ems: Array.from(message.text).length + 1});
  }

  return {
    addVideo(messages) {
      for (const message of messages) append(message, message.time, message.mode);
    },
    addLive(messages, now) {
      entries = entries.filter(entry => entry.time + duration > now);
      for (const message of messages) {
        if (message.id <= lastLiveId) continue;
        lastLiveId = message.id;
        const time = message.time / 1000;
        if (time + duration > now) append(message, time, 1);
      }
    },
    at(now) {
      let lo = 0, hi = entries.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (entries[mid].time + duration <= now) lo = mid + 1;
        else hi = mid;
      }
      const active = [];
      for (let i = lo; i < entries.length && entries[i].time <= now; i++) active.push(entries[i]);
      return active;
    },
  };
}

function positionComment(entry, now, duration, width, height, size, area, lanes) {
  const inset = Math.min(size / 2, height * 0.03);
  const line = size * 1.3;
  const band = Math.max(0, height * area - line - 2 * inset);
  const spacing = lanes > 1 ? band / (lanes - 1) : 0;
  const top = entry.mode === 4
    ? height - inset - line - (lanes - 1 - entry.lane) * spacing
    : inset + entry.lane * spacing;
  const fixed = entry.mode === 4 || entry.mode === 5;
  const extent = entry.ems * size;
  const progress = Math.max(0, Math.min(1, (now - entry.time) / duration));
  let x = width * (1 - progress) - extent * progress;
  if (entry.mode === 6) x = width * progress - extent * (1 - progress);
  return {...entry, x: fixed ? width / 2 : x, y: top, fixed, extent};
}

module.exports = {createCommentSchedule, positionComment};
