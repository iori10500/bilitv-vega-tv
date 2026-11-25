const test=require('node:test');
const assert=require('node:assert/strict');
const {pixels,displaySize,variantChoices,biliMedia,canFindCastQuality,matchingPage}=require('./quality');

test('show the video dimensions, including portrait and nonstandard frames',()=>{
  assert.equal(pixels(0,1080),'');
  assert.equal(displaySize(pixels(1920,1080)),'1080P · 1920 × 1080');
  assert.equal(displaySize(pixels(1920,810)),'1920 × 810');
  assert.equal(displaySize(pixels(1080,1920)),'1080 × 1920');
});
test('group equivalent variants while preserving audio language and frame rate',()=>{
  const base={width:1280,height:720,language:'zh',frameRate:30};
  const variants=variantChoices([
    {...base,id:1,active:true},{...base,id:2,bandwidth:900000},
    {...base,id:3,language:'en',width:1920,height:1080},
    {...base,id:4,frameRate:60},{...base,id:5,width:0},
  ]);
  assert.deepEqual(variants.map(v=>v.track.id),[4,1]);
});
test('use embedded CDN identifiers only for recognized Bilibili origins',()=>{
  assert.equal(biliMedia('https://cdn.bilivideo.com.example.org/video.mp4'),null);
  assert.equal(biliMedia('https://cdn.bilivideo.com@another.org/video.mp4'),null);
  assert.deepEqual(biliMedia('https://cdn.bilivideo.com/upgcxcode/01/02/301/file.mp4?x=4'),{cid:'301'});
  assert.deepEqual(biliMedia('http://cdn.bilivideo.cn/file.mp4'),{cid:''});
});

test('a single relay URL gets the catalog controls even without a known host',()=>{
  const item={castKey:1,directUrl:'http://192.168.1.2:9981/cast.mp4'};
  assert.equal(canFindCastQuality(item,null),true);
  assert.equal(canFindCastQuality(item,{choices:[{}]}),true);
  assert.equal(canFindCastQuality(item,{choices:[{},{}]}),false);
  assert.equal(canFindCastQuality({id:'video'},null),false);
});
test('resolve a relay title against actual page metadata, without accepting unrelated matches',()=>{
  const pages=[{cid:42,part:'第一集',duration:1345},{cid:43,part:'第二集',duration:570}];
  assert.equal(matchingPage(pages,'挑战？','挑战?',1344)?.cid,42);
  assert.equal(matchingPage(pages,'挑战','第二集',571)?.cid,43);
  assert.equal(matchingPage(pages,'挑战','其他视频',1344),undefined);
  assert.equal(matchingPage([...pages,{cid:44,part:'第三集',duration:1346}],'挑战','挑战',1345),undefined);
  assert.equal(matchingPage(pages,'挑战','挑战',0),undefined);
  assert.equal(matchingPage(pages,'挑战','其他视频',0,'43')?.cid,43);
});
