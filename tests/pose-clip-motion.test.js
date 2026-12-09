import {test} from "node:test";
import assert from "node:assert/strict";
import {captureClipMotion,applyClipMotion,validatePoseClipMotion} from "../src/pose-clip-motion.js";
import {sampleAnimationTrack,validateTimeline} from "../src/timeline.js";

const asset={id:"pearl", clips:["Idle","Kneel","Turn"],durations:[3,2,4]};
const actor={id:"one",asset:"pearl",name:"Pearl",loop:true,clip:"Kneel",speed:1};
const row=(clip,at,start,end,repeat=1,rate=1)=>({id:crypto.randomUUID(),clip,at,start,end,repeat,rate});
function at(blocks,time) {return sampleAnimationTrack(blocks,time);}
test("a saved kneeling performance replaces the default idle and remains editable",()=>{
  const motion=captureClipMotion(actor,asset,5);
  const clip={assetId:asset.id,keys:[{time:0},{time:5}],motion};
  validatePoseClipMotion({assets:[asset],poseClips:[clip]});
  const dest={...actor,clip:"Idle"};
  applyClipMotion(dest,clip,0,asset,8);
  assert.deepEqual(at(dest.animationTrack,3.5),{clip:"Kneel",time:1.5});
  assert.deepEqual(at(dest.animationTrack,5),{clip:"Kneel",time:1});
  assert.equal(clip.motion.blocks.some(b=>dest.animationTrack.some(a=>a.id===b.id)),false);
});
test("pasting a backing performance splits old repeats and preserves their phase outside the splice",()=>{
  const dest={...actor,animationTrack:[row("Turn",0,.5,3,4,2)]};
  const before=structuredClone(dest.animationTrack);
  const motion=captureClipMotion({...actor,loop:false},asset,1.8);
  applyClipMotion(dest,{motion},1.4,asset,5);
  validateTimeline({objects:[dest]},[asset]);
  for(const time of [0,.7,1.39,3.2,3.6,4.5,5]) {
    assert.ok(Math.abs(at(dest.animationTrack,time).time-at(before,time).time)<1e-7);
    assert.equal(at(dest.animationTrack,time).clip,"Turn");
  }
  assert.equal(at(dest.animationTrack,2).clip,"Kneel");
});
test("gaps inside the captured clip and outside a paste preserve the held frame",()=>{
  const motion=captureClipMotion({...actor,animationTrack:[row("Kneel",1,.5,1),row("Turn",2,1.5,2)]},asset,3);
  const dest={...actor,animationTrack:[row("Idle",0,0,.7),row("Turn",6,0,1)]};
  applyClipMotion(dest,{motion},1,asset,7);
  for(const [t,s,c] of [[.8,.7,"Idle"],[1.2,.5,"Kneel"],[2.7,1,"Kneel"],[3.8,2,"Turn"],[4.5,.7,"Idle"]])
    assert.deepEqual(at(dest.animationTrack,t),{clip:c,time:s});
});
