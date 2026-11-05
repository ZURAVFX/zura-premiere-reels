#!/usr/bin/env node
import {readFile,mkdir,copyFile,writeFile,stat,realpath} from 'node:fs/promises';
import {createReadStream,constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname,join,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
export const groups={youtube:['01 YouTube','YouTube'],'social-cutdown':['02 Social Cut-downs','SocialCutDown'],reel:['03 Reels','Reel']};
const slug=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,70)||'Untitled';
export function planPackage(manifest,output,base=process.cwd()){
 if(!manifest?.project||!Array.isArray(manifest.deliverables)||!manifest.deliverables.length)throw Error('Provide a project and non-empty deliverables array.');
 const root=resolve(output),seen=new Set();
 const files=manifest.deliverables.map(d=>{
  if(!groups[d.kind]||!d.title||!Number.isInteger(d.number)||d.number<1||!Number.isInteger(d.version??1)||(d.version??1)<1||!/^[A-Z]$/.test(d.option??'A'))throw Error('Each export needs kind, title, positive number/version and one uppercase option letter.');
  if(!d.file||!/\.mp4$/i.test(d.file))throw Error('Package only verified finished MP4 exports.');
  const option=d.option??'A',version=d.version??1,candidate=d.candidate===true||option!=='A';
  const filename=`${slug(manifest.project)}_${groups[d.kind][1]}_${String(d.number).padStart(2,'0')}_${slug(d.title)}_Option-${option}_v${String(version).padStart(2,'0')}.mp4`;
  const path=join('Review',...(candidate?['04 Options']:[]),groups[d.kind][0],filename),key=path.toLowerCase();
  if(seen.has(key))throw Error('Two exports have the same destination. Give distinct slots/options/versions.');seen.add(key);
  return {source:resolve(base,d.file),destination:join(root,path),path:path.replaceAll('\\','/'),kind:d.kind,title:d.title,number:d.number,option,version,candidate};
 });return {root,files};
}
const hash=async path=>{const digest=createHash('sha256');for await(const chunk of createReadStream(path))digest.update(chunk);return digest.digest('hex')};
async function safeDirectory(path,root){await mkdir(path,{recursive:true});const actual=await realpath(path),base=await realpath(root),part=relative(base,actual);if(part.startsWith('..')||isAbsolute(part))throw Error('Destination resolves outside the delivery folder.');}
export async function applyPackage(plan,manifest){
 await mkdir(plan.root,{recursive:true});
 // Complete preflight before copying any video. Existing content is never overwritten.
 const verified=[];
 for(const f of plan.files){const info=await stat(f.source);if(!info.isFile()||!info.size)throw Error('Missing or empty export: '+f.source);const sha256=await hash(f.source);let existing=false;try{await stat(f.destination);existing=true}catch(e){if(e.code!=='ENOENT')throw e}if(existing&&await hash(f.destination)!==sha256)throw Error('Destination already has different bytes: '+f.destination);verified.push({...f,bytes:info.size,sha256,existing});}
 for(const f of verified){await safeDirectory(dirname(f.destination),plan.root);if(!f.existing)await copyFile(f.source,f.destination,constants.COPYFILE_EXCL);if(await hash(f.destination)!==f.sha256)throw Error('Copied export did not match: '+f.destination);}
 const index={format:'oa-review-package-v1',project:manifest.project,review_stage:'artist',artist_status:'pending',management_status:'not-started',videos:verified.map(({source,destination,existing,...f})=>f)};
 const folder=join(plan.root,'Review');
 // The generated index can be refreshed; video files above are immutable.
 await writeFile(join(folder,'review-package.json'),JSON.stringify(index,null,2)+'\n');
 await writeFile(join(folder,'START HERE.md'),`# ${manifest.project} review\n\n${index.videos.length} exported videos, awaiting artist review.\n\n`+index.videos.map(f=>`- ${groups[f.kind][1]} ${String(f.number).padStart(2,'0')}: [${f.title}, option ${f.option}, v${String(f.version).padStart(2,'0')}](${encodeURI(f.path.replace(/^Review\//,''))})${f.candidate?' (option for selection)':''}`).join('\n')+'\n\nOpen https://oa-clip-review.vercel.app/new-review.html and choose this Review folder or its parent. First review your own selection, leave private notes and replace versions. Sign off to send only approved videos to management. Upload is a separate action; this package has not been uploaded or approved automatically.\n');
 return index;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2),value=flag=>args[args.indexOf(flag)+1];if(!args.includes('--manifest')||!args.includes('--output-dir'))throw Error('Usage: prepare-review-package.mjs --manifest <work.json> --output-dir <delivery> [--apply]');const path=resolve(value('--manifest')),manifest=JSON.parse(await readFile(path,'utf8')),plan=planPackage(manifest,value('--output-dir'),dirname(path));if(args.includes('--apply')){const index=await applyPackage(plan,manifest);console.log(JSON.stringify({written:true,folder:join(plan.root,'Review'),videos:index.videos.length,review_stage:'artist'}))}else console.log(JSON.stringify({written:false,files:plan.files},null,2));}catch(e){console.error(e.message);process.exitCode=1;}
}
