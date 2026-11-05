#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const args=process.argv.slice(2);
function option(name){const i=args.indexOf(name);if(i<0||!args[i+1])throw Error(`Missing ${name}`);return args[i+1];}
const normalise=text=>text.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g,'');
const profanity=/^(?:fuck(?:s|ed|ing|er|ers)?|motherfuck(?:er|ers|ing)?|shit(?:s|ty|ting|ted)?|bullshit|cunt(?:s)?|bitch(?:es|ing|y)?|bastard(?:s)?|bollocks|(?:arse|ass)hole(?:s)?|wank(?:er|ers|ing)?|twat(?:s)?|piss(?:ed|ing)?|dick(?:head|heads|s)?|cock(?:s)?|prick(?:s)?)$/;
try{
 const project=JSON.parse(await readFile(resolve(option('--project')),'utf8'));
 const duration=Number(option('--duration')),fps=Number(option('--fps'));
 if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(fps)||fps<1||fps>240||!Array.isArray(project.words))throw Error('Provide final reel-local words, duration and FPS.');
 const words=project.words;
 if(words.some(w=>typeof w.text!=='string'||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>duration+.001))throw Error('Invalid final reel word timings.');
 const matches=words.filter(w=>profanity.test(normalise(w.text)));
 const ranges=matches.map(w=>[Math.max(0,Math.floor((w.start-.04)*fps)/fps),Math.min(duration,Math.ceil((w.end+.04)*fps)/fps)]);
 const result={duration_seconds:duration,fps,ranges,matched_words:matches.map(({text,start,end})=>({text,start,end})),review:'Exact whole-word candidates from timed captions, not acoustic confirmation. Check uncertain recognition and boundaries before applying. No text is changed.'};
 await writeFile(resolve(option('--output')),JSON.stringify(result,null,2));console.log(JSON.stringify({matches:matches.length,ranges}));
}catch(error){console.error(error.message);process.exitCode=1;}
