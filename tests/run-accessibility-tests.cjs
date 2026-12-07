const {execFileSync}=require('node:child_process');
const path=require('node:path');const fs=require('node:fs');
const root=path.resolve(__dirname,'..');const build=path.join(root,'.relay-test-build');
const tsc=require.resolve('typescript/bin/tsc',{paths:[root]});
const version=execFileSync(process.execPath,[tsc,'--version'],{encoding:'utf8'});
const modern=Number(version.match(/Version (\d+)/)?.[1])>=6;
execFileSync(process.execPath,[tsc,...(modern?['--ignoreConfig']:[]),'--target','ES2022','--module','CommonJS','--moduleResolution',modern?'bundler':'node','--skipLibCheck','--strict','--noUncheckedIndexedAccess','--rootDir','src','--outDir',build,'src/shared/accessibility.ts'],{cwd:root,stdio:'inherit'});
fs.writeFileSync(path.join(build,'package.json'),'{"type":"commonjs"}\n');
execFileSync(process.execPath,['--test','tests/accessibility.test.cjs'],{cwd:root,stdio:'inherit'});
