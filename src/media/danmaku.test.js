const test=require('node:test');
const assert=require('node:assert/strict');
const {createCommentSchedule,positionComment}=require('./danmaku');

function comment(id,time,mode=1,text='这条弹幕要横穿屏幕') {
  return {id,time,mode,text};
}

test('dense bursts cannot replace comments mid-flight or change their lanes',()=>{
  const schedule=createCommentSchedule(3,6,'');
  schedule.addVideo(Array.from({length:800},(_,i)=>comment(i+1,i/100)));
  for(const time of [0.02,0.5,3,5.999]) {
    assert.deepEqual(schedule.at(time).map(row=>[row.key,row.lane]),[[1,0],[2,1],[3,2]]);
  }
  assert.deepEqual(schedule.at(6.03).map(row=>row.lane),[0,1,2]);
  assert.ok(schedule.at(6.03).every(row=>row.key>=601));
  assert.equal(schedule.at(30).length,0);
  assert.equal(schedule.at(3)[0].key,1); // seek back
});

test('ordinary and reverse scrolling cross the measured viewport at subsecond positions',()=>{
  for(const [width,height] of [[960,540],[1280,720],[1920,1080],[3840,2160],[1120,800]]) {
    const schedule=createCommentSchedule(3,4,'');
    schedule.addVideo([comment(1,2),comment(2,2,6)]);
    const start=schedule.at(2), size=32*Math.min(width/1920,height/1080);
    const place=(item,time)=>positionComment(item,time,4,width,height,size,0.35,3);
    const right=place(start[0],2),left=place(start[1],2);
    assert.equal(right.x,width); assert.ok(left.x+left.extent<=0);
    const mid=place(start[0],4);
    assert.ok(mid.x<width/2&&mid.x+mid.extent>width/2);
    assert.ok(place(start[0],4.05).x<mid.x);
    assert.equal(place(start[0],6).x+mid.extent,0);
    assert.equal(place(start[1],6).x,width);
    assert.ok(right.y<left.y && left.y<height*0.35);
    assert.deepEqual(place(start[0],4),mid); // paused time
  }
});

test('fixed comments center on the correct edge and filters do not reserve lanes',()=>{
  const schedule=createCommentSchedule(3,8,'过滤，blocked');
  schedule.addVideo([comment(1,0,1,'被过滤'),comment(2,0,5),comment(3,0,4),comment(4,0,2)]);
  const rows=schedule.at(3).map(entry=>positionComment(entry,3,8,1920,1080,32,0.35,3));
  assert.equal(rows.length,3);
  assert.ok(rows[0].fixed && rows[1].fixed);
  assert.equal(rows[0].x,960); assert.equal(rows[1].x,960);
  assert.ok(rows[0].y<50 && rows[1].y>1000);
});

test('live batches share stable lanes across history eviction and expire on the wall clock',()=>{
  const schedule=createCommentSchedule(2,6,'');
  const base=1700000000;
  const live=(i,offset)=>comment(i,1000*(base+offset));
  schedule.addLive([live(1,0),live(2,0.1)],base+0.2);
  schedule.addLive([live(2,0.1),live(3,1),live(4,1.5)],base+2);
  assert.deepEqual(schedule.at(base+3).map(entry=>entry.key),[1,2]);
  schedule.addLive([live(4,1.5),live(5,6.05)],base+6.1);
  assert.deepEqual(schedule.at(base+6.2).map(entry=>[entry.key,entry.lane]),[[5,0]]);
  assert.equal(schedule.at(base+13).length,0);
});
