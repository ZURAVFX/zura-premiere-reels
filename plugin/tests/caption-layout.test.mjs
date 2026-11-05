import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const builder=fileURLToPath(new URL('../skills/zura-premiere-reels/scripts/build-caption-projects.mjs',import.meta.url));
test('speaker breaks retain complete preset-sized caption grouping and timing',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'zura-layout-'));
 try {
  const words=Array.from({length:12},(_,i)=>({text:`word${i}`,start:i,end:i+0.9}));
  await writeFile(join(dir,'selection.json'),JSON.stringify({selectedPreset:'fixture',settings:{wordsPerLine:4}}));
  await writeFile(join(dir,'words.json'),JSON.stringify({words}));
  await writeFile(join(dir,'manifest.json'),JSON.stringify({source_fps:25,speaker_turns:[{start:0,end:5,speaker:1},{start:5,end:12,speaker:2}],reels:[{title:'Sample',segments:[[0,12]]}]}));
  const run=spawnSync(process.execPath,[builder,'--selection',join(dir,'selection.json'),'--transcript',join(dir,'words.json'),'--manifest',join(dir,'manifest.json'),'--output-dir',join(dir,'out')],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const result=JSON.parse(await readFile(join(dir,'out','Sample.oa-caption-project.json'),'utf8'));
  assert.equal(result.version,5);
  assert.equal(result.sourceDuration,12);
  const groups=[];let group=[];
  for(const word of result.words){group.push(word);if(word.lineBreakAfter){groups.push(group);group=[];}}
  if(group.length)groups.push(group);
  assert.deepEqual(groups.map(g=>g.length),[4,1,4,3]);
  assert.ok(groups.every(g=>new Set(g.map(w=>w.speaker)).size===1));
  assert.deepEqual(result.words.map(({text,start,end})=>({text,start,end})),words);
  await writeFile(join(dir,'manifest.json'),JSON.stringify({source_fps:25,speaker_turns:[{start:0,end:5,speaker:1},{start:5,end:12,speaker:2}],reels:[{title:'Second leads',primary_speaker:2,segments:[[0,12]]},{title:'First leads',primary_speaker:1,segments:[[0,12]]}]}));
  const roles=spawnSync(process.execPath,[builder,'--selection',join(dir,'selection.json'),'--transcript',join(dir,'words.json'),'--manifest',join(dir,'manifest.json'),'--output-dir',join(dir,'out')],{encoding:'utf8'});
  assert.equal(roles.status,0,roles.stderr);
  const second=JSON.parse(await readFile(join(dir,'out','Second leads.oa-caption-project.json'),'utf8'));
  const first=JSON.parse(await readFile(join(dir,'out','First leads.oa-caption-project.json'),'utf8'));
  assert.deepEqual(second.words.map(w=>w.speaker),result.words.map(w=>w.speaker===1?2:1));
  assert.deepEqual(first.words,result.words);
  await writeFile(join(dir,'manifest.json'),JSON.stringify({source_fps:25,speaker_turns:[{start:0,end:5,speaker:1},{start:5,end:12,speaker:2}],reels:[{title:'Sample',segments:[[0,12]]}]}));
  const authored=words.map((word,index)=>({...word,lineBreakAfter:index===2||index===7}));
  await writeFile(join(dir,'words.json'),JSON.stringify({words:authored}));
  const rerun=spawnSync(process.execPath,[builder,'--selection',join(dir,'selection.json'),'--transcript',join(dir,'words.json'),'--manifest',join(dir,'manifest.json'),'--output-dir',join(dir,'out')],{encoding:'utf8'});
  assert.equal(rerun.status,0,rerun.stderr);
  const revised=JSON.parse(await readFile(join(dir,'out','Sample.oa-caption-project.json'),'utf8'));
  assert.deepEqual(revised.words.map(w=>w.lineBreakAfter),authored.map((w,i)=>i===4?true:w.lineBreakAfter));
 } finally {await rm(dir,{recursive:true,force:true});}
});
