import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFile(resolve(root,name),'utf8');
test('release bundles the verified source and preserves the compact reels route',async()=>{
 const manifest=JSON.parse(await read('assets/zura-premiere-mcp-source.manifest.json'));
 const zip=await readFile(resolve(root,'assets/zura-premiere-mcp-source.zip'));
 assert.equal(createHash('sha256').update(zip).digest('hex'),manifest.bundled_source_sha256);
 assert.equal(zip.length,manifest.bundled_source_bytes);
 assert.equal(manifest.source_repository,'https://github.com/ZURAVFX/zura-premiere-mcp');
 assert.match(manifest.source_commit,/^[a-f0-9]{40}$/);
 assert.equal(manifest.source_package_version,'1.28.0');
 assert.equal(JSON.parse(await read('.codex-plugin/plugin.json')).version,'1.10.1');
 const config=JSON.parse(await read('.mcp.json'));
 assert.equal(config.mcpServers['zura-premiere-mcp'].env.PREMIERE_MCP_TOOL_PACKS,'reels');
});
test('static face centring and exceptional corrections agree across workflow instructions',async()=>{
 const skill=await read('skills/zura-premiere-reels/SKILL.md');
 const modes=await read('skills/zura-premiere-reels/references/framing-modes.md');
 const refs=await read('skills/zura-premiere-reels/references/approved-references.md');
 assert.match(skill,/Default to static framing/);
 assert.match(skill,/Only use returned boundaries within the requested range/);
 assert.match(skill,/confirm the frames immediately before and after each boundary/);
 assert.match(skill,/face\/head centre within 1%/);
 assert.match(skill,/A static crop does not keep a moving head exactly centred/);
 assert.match(skill,/strict no-tracking brief rules out that exception/);
 assert.match(modes,/set_clip_position_path_batch/);
 assert.match(modes,/Never animate the crop from speaker one to speaker two/);
 assert.match(refs,/Add an outro only when the current brief explicitly requests one/);
 assert.match(refs,/Temporal inspection is required/);
 assert.match(skill,/secondary-speaker S2|Caption Studio S2/);
});

test('Windows setup restores native module discovery before hashing or bootstrap',async()=>{
 for(const name of ['scripts/setup-zura-premiere-reels.ps1','scripts/bootstrap-zura-premiere-reels.ps1']){
  const script=await read(name);
  assert.ok(script.includes('$env:PSModulePath = "$PSHOME\\Modules;$env:PSModulePath"'));
  assert.ok(script.indexOf('$env:PSModulePath =')<script.indexOf(name.includes('bootstrap')?'function Refresh-SessionPath':'$bundleHash ='));
 }
});

test('native tracking is opt-in and never installs the rejected custom tracker',async()=>{
 const skill=await read('skills/zura-premiere-reels/SKILL.md');
 const modes=await read('skills/zura-premiere-reels/references/framing-modes.md');
 assert.match(skill,/Static framing remains the default/);
 assert.match(skill,/motion_preset: "slower"/);
 assert.match(modes,/Do not install a custom tracking panel/);
 assert.match(modes,/analysis is asynchronous/);
 assert.match(modes,/normal static Reframe Offset/);
 assert.match(modes,/normalised, not a raw pixel value/);
 assert.match(modes,/Never read\/write opaque Generated Keyframes/);
 for(const name of ['scripts/setup-zura-premiere-reels.ps1','scripts/setup-zura-premiere-reels.mjs']) assert.doesNotMatch(await read(name),/subject-reframe|opencv|YuNet/);
});
