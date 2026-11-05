import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const builder=fileURLToPath(new URL('../skills/zura-premiere-reels/scripts/build-caption-projects.mjs',import.meta.url));

test('fixed identity palette survives changed reel leads, cuts and reaction-shot words',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'zura-palette-'));
 try {
  const words=[
   {text:'Tom',start:0,end:.5,speaker:1},
   {text:'Chris',start:1,end:1.5,speaker:2},
   {text:'off-camera',start:2,end:2.5,speaker:1},
   {text:'unused',start:5,end:5.5}
  ];
  const settings={wordsPerLine:4,highlightColour:'#ff8800',speaker2HighlightColour:'#00ff00',customField:{preserve:true}};
  await writeFile(join(dir,'selection.json'),JSON.stringify({selectedPreset:'V4V_EM_v4',settings}));
  await writeFile(join(dir,'words.json'),JSON.stringify({words}));
  const reels=[{title:'Tom leads',primary_speaker:1,segments:[[0,1.6],[2,3]]},{title:'Chris leads',primary_speaker:2,segments:[[0,1.6],[2,3]]}];
  const manifest={source_fps:24,speaker_palette:{1:2,2:1},reels};
  async function run(value){
   await writeFile(join(dir,'manifest.json'),JSON.stringify(value));
   return spawnSync(process.execPath,[builder,'--selection',join(dir,'selection.json'),'--transcript',join(dir,'words.json'),'--manifest',join(dir,'manifest.json'),'--output-dir',join(dir,'out')],{encoding:'utf8'});
  }
  const result=await run(manifest);assert.equal(result.status,0,result.stderr);
  for(const reel of reels){
   const p=JSON.parse(await readFile(join(dir,'out',`${reel.title}.oa-caption-project.json`),'utf8'));
   assert.deepEqual(p.words.map(w=>w.speaker),[2,1,2]);
   assert.deepEqual(p.words.map(({text,start,end})=>({text,start,end})),[{text:'Tom',start:0,end:.5},{text:'Chris',start:1,end:1.5},{text:'off-camera',start:1.6,end:2.1}]);
   assert.deepEqual(p.settings,settings);
   assert.equal(p.words[0].lineBreakAfter,true);assert.equal(p.words[1].lineBreakAfter,true);
  }
  assert.match((await run({...manifest,speaker_palette:undefined})).stderr,/explicit batch speaker_palette/);
  assert.notEqual((await run({...manifest,speaker_palette:{1:2}})).status,0);
  assert.match((await run({...manifest,speaker_palette:{1:1,2:1}})).stderr,/distinct palette/);
  assert.match((await run({...manifest,reels:[{title:'Unknown retained',segments:[[5,6]]}]})).stderr,/Unmapped speaker/);
  assert.notEqual((await run({...manifest,speaker_palette:{3:1}})).status,0);
 } finally {await rm(dir,{recursive:true,force:true});}
});
