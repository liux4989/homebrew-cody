#!/usr/bin/env node
// Homebrew installs only this launcher. Never consult or delegate to the v1 installation.
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const api = 'https://cody-redesign-api.liux4989.workers.dev';
const root = join(homedir(), '.local/share/cody/redesign');
const current = join(root, 'current');
const version = /^v\d+\.\d+\.\d+$/;
const fields = (value, names) => assert.deepEqual(Object.keys(value).sort(), names.split(' ').sort(), 'Invalid stable release fields');

export function verifyIndex(index) {
  fields(index, 'version core sourceSha connectorProtocols runtime plugins');
  assert.equal(index.version, 2);
  assert.match(index.core, version);
  assert.match(index.sourceSha, /^[a-f0-9]{40}$/);
  assert.deepEqual(index.connectorProtocols, [3]);
  fields(index.plugins, 'amp');
  for (const [entry, prefix, name, ext] of [[index.runtime,'connector-','cody-connector-','tgz'],[index.plugins.amp,'plugin-amp-','cody-plugin-amp-','tar.gz']]) {
    fields(entry,'tag asset');
    assert.ok(entry.tag.startsWith(prefix) && version.test(entry.tag.slice(prefix.length)), 'Invalid artifact tag');
    const a = entry.asset;
    fields(a,'id name size digest');
    assert.equal(a.name,name + entry.tag.slice(prefix.length + 1) + '.' + ext);
    assert.ok(Number.isSafeInteger(a.id) && a.id > 0 && Number.isSafeInteger(a.size) && a.size > 0 && a.size <= 64 * 1024 * 1024);
    assert.match(a.digest,/^sha256:[0-9a-f]{64}$/);
  }
  assert.notEqual(index.runtime.asset.id,index.plugins.amp.asset.id);
  return index;
}

async function selection() {
  const res = await fetch(`${api}/api/chat/release-index`, {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if (res.status !== 200) throw new Error(`Stable index unavailable: HTTP ${res.status}`);
  let size = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    if ((size += chunk.length) > 16384) throw new Error('Oversized stable index');
    chunks.push(chunk);
  }
  return verifyIndex(JSON.parse(Buffer.concat(chunks)));
}

function unpack(stage, prefix, entry, index) {
  const {id,name,size,digest} = entry.asset;
  const bytes = execFileSync('gh',['api','--hostname','github.com',`repos/liux4989/cody/releases/assets/${id}`,
    '-H','Accept: application/octet-stream'],{timeout:120000,maxBuffer:64 * 1024 * 1024});
  assert.ok(bytes.length === size && `sha256:${createHash('sha256').update(bytes).digest('hex')}` === digest, `Release digest or size mismatch: ${name}`);
  const archive = join(stage,name);
  writeFileSync(archive, bytes,{flag:'wx',mode:0o600});
  const tar = args => execFileSync('tar',args,{encoding:'utf8',cwd:stage,maxBuffer:16 * 1024 * 1024});
  const names = tar(['-tzf',archive]).trimEnd().split('\n').map(n => n.replace(/\/$/,''));
  assert.ok(new Set(names).size === names.length && names.every(n => n.split('/')[0] === prefix &&
    n.split('/').every(part => /^[A-Za-z0-9_@.+-]+$/.test(part) && part !== '.' && part !== '..')) &&
    tar(['-tvzf',archive]).trimEnd().split('\n').every(line => ['-','d'].includes(line[0])), 'Unsafe release archive');
  tar(['-xzf',archive,'--no-same-owner','--no-same-permissions']);
  rmSync(archive);
  assert.deepEqual(JSON.parse(readFileSync(join(stage,prefix,'release.json'))),
    {core:index.core,sourceSha:index.sourceSha,connectorProtocols:index.connectorProtocols,tag:entry.tag}, 'Wrong embedded release identity');
}

async function update() {
  const index = await selection();
  mkdirSync(root,{recursive:true,mode:0o700});
  const stage = mkdtempSync(join(root,'.stage-'));
  const link = join(root,`.activate-${randomUUID()}`);
  try {
    unpack(stage,'package',index.runtime,index);
    unpack(stage,'cody-channel',index.plugins.amp,index);
    assert.deepEqual(await selection(),index,'Stable index changed during download; retry');
    writeFileSync(join(stage,'index.json'),JSON.stringify(index));
    // Install freshly verified bytes. Running Workers keep their original immutable directory.
    const dir = `${index.sourceSha}-${randomUUID()}`;
    renameSync(stage,join(root,dir));
    symlinkSync(dir,link);
    renameSync(link,current);
    console.log(`Installed ${index.runtime.tag} and ${index.plugins.amp.tag} (${index.core}).`);
  } finally { rmSync(link,{force:true}); rmSync(stage,{recursive:true,force:true}); }
}

async function main(args) {
  const [major,minor] = process.versions.node.split('.').map(Number);
  assert.ok(major > 22 || major === 22 && minor >= 18,'Use Node 22.18 or newer');
  if (args.length === 1 && args[0] === 'update') return update();
  if (!existsSync(current)) throw new Error('Run cody update to install the stable release');
  const dir = realpathSync(current);
  if (args.length === 1 && args[0] === 'amp-plugin-path') return console.log(join(dir,'cody-channel'));
  if (args.length === 1 && args[0] === '--version') return console.log(JSON.parse(readFileSync(join(dir,'index.json'))).runtime.tag);
  const child = spawn(process.execPath,[join(dir,'package/connector/src/cody.mjs'),...args],{stdio:'inherit'});
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>child.kill(signal));
  await new Promise((resolve,reject) => { child.on('error',reject); child.on('exit',(code,signal) => {process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 143); resolve();}); });
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url)
  main(process.argv.slice(2)).catch(error => { console.error(`Cody: ${error.message}`); process.exitCode = 1; });
