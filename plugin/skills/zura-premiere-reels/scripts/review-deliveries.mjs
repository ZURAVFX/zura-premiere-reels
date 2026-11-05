#!/usr/bin/env node
// Technical export checks and review sheets, never automatic visual approval.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
const args=process.argv.slice(2);
function option(name){const i=args.indexOf(name);if(i<0||!args[i+1])throw new Error(`Missing ${name} <path>`);return resolve(args[i+1]);}
function run(command,args){const r=spawnSync(command,args,{encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,windowsHide:true});if(r.error||r.status!==0)throw new Error(`${command}: ${r.error?.message||r.stderr||`exit ${r.status}, signal ${r.signal}`}`);return r.stdout;}
function rate(value){const [n,d=1]=String(value).split('/').map(Number);return n/d;}
try{
 const manifestPath=option('--manifest'),out=option('--output-dir');
 const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 if(!Array.isArray(manifest.reels)||!manifest.reels.length)throw new Error('Manifest needs reels with file, width, height, fps, duration_seconds and optional timeline cut_seconds.');
 await mkdir(out,{recursive:true});
 const results=[];
 for(const [index,reel] of manifest.reels.entries()){
  const result={file:reel.file,technical_verified:false,visual_review:'pending',audio_review:'pending'};
  try{
   if(typeof reel.file!=='string'||![reel.width,reel.height,reel.fps,reel.duration_seconds].every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid delivery expectations.');
   const file=resolve(dirname(manifestPath),reel.file),cuts=reel.cut_seconds??[];
   if(!Array.isArray(cuts)||cuts.some(v=>!Number.isFinite(v)||v<=0||v>=reel.duration_seconds))throw new Error('Cuts must be timeline seconds strictly inside the reel.');
   const movementTimes=reel.review_times_seconds??[];
   if(!Array.isArray(movementTimes)||movementTimes.length>120||movementTimes.some(v=>!Number.isFinite(v)||v<0||v>=reel.duration_seconds))throw new Error('Review times must contain at most 120 timeline seconds inside the reel.');
   const probe=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]));
   const video=probe.streams.find(s=>s.codec_type==='video');
   if(!video)throw new Error('No video stream.');
   const fps=rate(video.r_frame_rate),duration=Number(probe.format.duration);
   result.observed={width:video.width,height:video.height,fps,duration_seconds:duration,has_audio:probe.streams.some(s=>s.codec_type==='audio')};
   const failures=[];
   if(video.width!==reel.width||video.height!==reel.height)failures.push('dimensions');
   if(Math.abs(fps-reel.fps)>0.001)failures.push('frame rate');
   if(!Number.isFinite(duration)||Math.abs(duration-reel.duration_seconds)>1/reel.fps+0.001)failures.push('duration');
   if(reel.require_audio!==false&&!result.observed.has_audio)failures.push('missing audio');
   if(failures.length)throw new Error(`Export mismatch: ${failures.join(', ')}`);
   const last=Math.max(0,Math.round(reel.duration_seconds*fps)-1);
   const frameNumbers=[...new Set([0,Math.floor(last/2),last,...movementTimes.map(t=>Math.min(last,Math.round(t*fps))),...cuts.flatMap(t=>[Math.max(0,Math.round(t*fps)-1),Math.min(last,Math.round(t*fps))])])].sort((a,b)=>a-b);
   const columns=Math.min(5,frameNumbers.length),rows=Math.ceil(frameNumbers.length/columns);
   const sheet=join(out,`reel-${String(index+1).padStart(2,'0')}-review.jpg`);
   run('ffmpeg',['-v','error','-nostdin','-i',file,'-vf',`select='${frameNumbers.map(n=>`eq(n,${n})`).join('+')}',scale=270:480,tile=${columns}x${rows}`,'-frames:v','1','-y',sheet]);
   result.technical_verified=true;
   result.review_sheet=sheet;
   result.sample_times_seconds=frameNumbers.map(n=>n/fps);
   result.verification_scope='Metadata and sampled review images only. Inspect the sheet and actual playback for framing, captions, speech, timing and motion. No speaker identity or visual approval inferred.';
  }catch(error){result.error=error.message;}
  results.push(result);
 }
 const report={version:1,reels:results,technical_verified:results.every(r=>r.technical_verified),visual_review:'pending',audio_review:'pending'};
 const path=join(out,'delivery-review.json');await writeFile(path,JSON.stringify(report,null,2));
 console.log(JSON.stringify({report:path,reels:results.length,technical_verified:report.technical_verified,visual_review:'pending',audio_review:'pending'}));
 if(!report.technical_verified)process.exitCode=1;
}catch(error){console.error(error.message);process.exitCode=1;}
