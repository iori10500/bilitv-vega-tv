const popular = 'https://www.bilibili.com/v/popular/all';
function videoUrl(id, page = 1) {
  return 'https://player.bilibili.com/player.html?bvid=' + id + '&p=' + page + '&autoplay=1';
}

function destination(input) {
  const text = input.trim();
  if (!text) return null;
  if (/^BV[0-9a-zA-Z]{10}$/.test(text)) return videoUrl(text);
  const match = text.match(/^https:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9a-zA-Z]{10})(?:\/|[?#]|$)/);
  if (match) {
    const part = text.match(/[?&]p=([1-9][0-9]*)(?:[&#]|$)/);
    return videoUrl(match[1], part ? part[1] : 1);
  }
  return 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(text);
}

module.exports = {destination, popular};
