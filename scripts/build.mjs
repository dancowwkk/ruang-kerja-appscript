import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const template = await readFile('apps-script/Index.html','utf8');
const marker = '<!-- RK_HOSTING_CLIENT -->';
if (template.split(marker).length !== 2) throw Error('Penanda Firebase dalam Index.html tidak sesuai.');
await rm('dist',{recursive:true,force:true});
await mkdir('dist/assets',{recursive:true});
await cp('web/static','dist',{recursive:true});
const bundle = await build({entryPoints:['web/firebase.js'],entryNames:'firebase-[hash]',outdir:'dist/assets',
  bundle:true,minify:true,metafile:true,format:'iife',target:'es2020',legalComments:'eof'});
const file = Object.keys(bundle.metafile.outputs).find(p=>p.endsWith('.js'));
await writeFile('dist/index.html', template.replace(marker, '<title>Ruang Kerja</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/rk-180.png"><meta name="theme-color" content="#16201b"><script src="/assets/'+basename(file)+'"></script>'));
console.log('Firebase Hosting siap di dist/.');
