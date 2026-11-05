#!/usr/bin/env node
// Generate only synthetic tone assets. Never copies reference/client audio.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const args=process.argv.slice(2);
function option(name){const i=args.indexOf(name);if(i<0||!args[i+1])throw Error(`Missing ${name}`);return resolve(args[i+1]);}
try{
 const manifest=JSON.parse(await readFile(option('--manifest'),'utf8')),out=option('--output-dir');
 if(!Number.isFinite(manifest.duration_seconds)||manifest.duration_seconds<=0||!Array.isArray(manifest.ranges))throw Error('Provide duration_seconds and final-timeline ranges [[start,end]].');
 const ranges=manifest.ranges.map(r=>{if(!Array.isArray(r)||r.length!==2||!r.every(Number.isFinite)||r[0]<0||r[1]<=r[0]||r[1]>manifest.duration_seconds)throw Error('Invalid censor range');return [...r];}).sort((a,b)=>a[0]-b[0]);
 const merged=[];for(const r of ranges){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push(r);}
 await mkdir(out,{recursive:true});const cues=[],sr=48000,amplitude=Math.SQRT2*10**(-12.4/20);
 for(const [index,[start,end]] of merged.entries()){
  const count=Math.ceil((end-start)*sr),buffer=Buffer.alloc(44+count*2);
  buffer.write('RIFF');buffer.writeUInt32LE(buffer.length-8,4);buffer.write('WAVEfmt ',8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(sr,24);buffer.writeUInt32LE(sr*2,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(count*2,40);
  for(let n=0;n<count;n++){const fade=Math.min(1,n/240,(count-1-n)/240);buffer.writeInt16LE(Math.round(32767*amplitude*Math.max(0,fade)*Math.sin(2*Math.PI*1000*n/sr)),44+2*n);}
  const file=join(out,`censor-${String(index+1).padStart(3,'0')}.wav`);await writeFile(file,buffer);
  cues.push({file,start_seconds:start,end_seconds:end,dialogue_mute_db:-96});
 }
 const receipt={profile:'v4v-reference-1000hz',frequency_hz:1000,steady_rms_dbfs:-12.4,edge_fade_seconds:.005,sample_rate:sr,cues,verification:'Generated assets only. Apply dialogue muting and tone placements in Premiere; verify rendered audio.'};
 await writeFile(join(out,'censor-plan.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
}catch(error){console.error(error.message);process.exitCode=1;}
