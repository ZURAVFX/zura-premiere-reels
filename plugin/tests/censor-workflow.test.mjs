import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../skills/zura-premiere-reels/',import.meta.url));
test('whole-word detection and generated tone keep final timing and do not match innocent substrings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'zura-censor-'));
 try{
  const words=['Scunthorpe','class','shit.','fucking','hello'].map((text,i)=>({text,start:i,end:i+.3}));
  await writeFile(join(dir,'words.json'),JSON.stringify({words}));
  const run=(name,args)=>spawnSync(process.execPath,[join(root,'scripts',name),...args],{encoding:'utf8'});
  const detect=run('detect-censor-words.mjs',['--project',join(dir,'words.json'),'--duration','5','--fps','25','--output',join(dir,'ranges.json')]);
  assert.equal(detect.status,0,detect.stderr);
  const plan=JSON.parse(await readFile(join(dir,'ranges.json'),'utf8'));
  assert.deepEqual(plan.matched_words.map(w=>w.text),['shit.','fucking']);
  assert.deepEqual(plan.ranges,[[1.96,2.36],[2.96,3.36]]);
  const tones=run('build-censor-tones.mjs',['--manifest',join(dir,'ranges.json'),'--output-dir',join(dir,'tones')]);
  assert.equal(tones.status,0,tones.stderr);
  const wav=await readFile(join(dir,'tones','censor-001.wav'));
  assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.readUInt32LE(24),48000);
  let sum=0,count=0;for(let n=1000;n<18000;n++){const x=wav.readInt16LE(44+n*2)/32768;sum+=x*x;count++;}
  assert.ok(Math.abs(20*Math.log10(Math.sqrt(sum/count))+12.4)<.02);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('pacing requires contextual review and Morph Cut requires rendered evidence',async()=>{
 const doc=await readFile(join(root,'references/social-pacing-morph-cut.md'),'utf8');
 assert.match(doc,/review candidates, not automatic deletions/);
 assert.match(doc,/Start with 3 frames/);
 assert.match(doc,/at most 4 frames/);
 assert.match(doc,/Do not morph rendered caption text/);
 assert.match(doc,/successful placement receipt does not establish analysis completion/);
 assert.match(doc,/remove only that run-owned transition/);
});
