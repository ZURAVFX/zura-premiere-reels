import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../skills/zura-premiere-reels/scripts/review-deliveries.mjs',import.meta.url));
test('real export review checks metadata, cuts and failure without claiming visual approval',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'zura-review-'));
 try{
  const file=join(dir,'video with spaces.mp4');
  const encode=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=red:s=108x192:r=25','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','1','-c:v','libx264','-c:a','aac',file],{encoding:'utf8',windowsHide:true});
  assert.equal(encode.status,0,encode.error?.message||encode.stderr);
  const manifest=join(dir,'manifest.json');
  const reel={file,width:108,height:192,fps:25,duration_seconds:1,cut_seconds:[0.4],review_times_seconds:[0.72,0.72]};
  const invoke=()=>spawnSync(process.execPath,[script,'--manifest',manifest,'--output-dir',join(dir,'review')],{encoding:'utf8',windowsHide:true});
  await writeFile(manifest,JSON.stringify({reels:[reel]}));
  const run=invoke();assert.equal(run.status,0,run.stderr);
  const result=JSON.parse(await readFile(join(dir,'review','delivery-review.json'),'utf8'));
  assert.equal(result.technical_verified,true);
  assert.equal(result.visual_review,'pending');assert.equal(result.audio_review,'pending');
  assert.ok(result.reels[0].sample_times_seconds.includes(0.36));
  assert.ok(result.reels[0].sample_times_seconds.includes(0.4));
  assert.equal(result.reels[0].sample_times_seconds.filter(t=>t===0.72).length,1);
  assert.ok((await stat(result.reels[0].review_sheet)).size>0);
  await writeFile(manifest,JSON.stringify({reels:[{...reel,fps:24}]}));
  assert.equal(invoke().status,1);
  const mismatch=JSON.parse(await readFile(join(dir,'review','delivery-review.json'),'utf8'));
  assert.equal(mismatch.technical_verified,false);
  assert.match(mismatch.reels[0].error,/frame rate/);
  await writeFile(manifest,JSON.stringify({reels:[{...reel,review_times_seconds:[1]}]}));
  assert.equal(invoke().status,1);
  const invalid=JSON.parse(await readFile(join(dir,'review','delivery-review.json'),'utf8'));
  assert.match(invalid.reels[0].error,/Review times/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
