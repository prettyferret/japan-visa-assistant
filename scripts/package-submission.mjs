// Source-only coursework archive. No app state, dependencies, builds or model weights.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';

const root=process.cwd();
const output=path.resolve(process.argv[2]||'submission/idz1-final.zip');
if(fs.existsSync(output))throw Error('Output already exists; choose a new filename: '+output);
const stage=fs.mkdtempSync(path.join(os.tmpdir(),'idz1-package-'));
const folder='visa-assistant-idz1';const destination=path.join(stage,folder);
fs.mkdirSync(destination);
const blocked=new Set(['node_modules','dist','build','.git','.cache','.pnpm-store','__MACOSX']);
const files=[];
function copy(relative){
 const source=path.join(root,relative),stat=fs.lstatSync(source);
 if(stat.isSymbolicLink())throw Error('Symlink not allowed in source archive: '+relative);
 const name=path.basename(relative);
 if(blocked.has(name)||name==='.DS_Store'||name.startsWith('.env')||/\.(zip|log|pem|key)$/i.test(name))return;
 if(stat.isDirectory()){for(const child of fs.readdirSync(source).sort())copy(path.join(relative,child));return;}
 if(!stat.isFile())throw Error('Unexpected file type: '+relative);
 const target=path.join(destination,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(source,target);fs.chmodSync(target,0o644);files.push(relative);
}
const roots=['.nvmrc','AGENTS.md','README.md','PRD.md','DESIGN.md','ARCHITECTURE.md','STATUS.md','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','vite.config.ts','index.html','prompt-lab.html','src','public','scripts','references','plans','maintenance','submission/v4','submission/final-readiness-audit.md'];
for(const relative of roots)copy(relative);
for(const file of fs.readdirSync(path.join(root,'archive')).filter(name=>name.endsWith('.md')).sort())copy(path.join('archive',file));
const dangerous=[/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\bAKIA[A-Z0-9]{16}\b/,/\bgh[pousr]_[A-Za-z0-9]{30,}\b/,/\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}\b/,/\/(?:Users|home)\/[^/\s]+\//];
const findings=[];
for(const relative of files){
 if(relative.startsWith('public'+path.sep))continue; // Vendored runtime bundles/assets are separately enumerated; no user input is copied.
 if(!/\.(md|json|[cm]?js|tsx?|html|css|ya?ml)$/.test(relative))continue;
 const text=fs.readFileSync(path.join(destination,relative),'utf8');
 if(dangerous.some(pattern=>pattern.test(text)))findings.push(relative);
}
if(findings.length)throw Error('Review possible private content before packaging (contents withheld): '+findings.join(', '));
const note=`# Перед отправкой\n\nЭто архив исходников приложения, не весь комплект сдачи.\n\n1. Установите Node/pnpm по README, выполните pnpm install --frozen-lockfile и pnpm dev.\n2. Вход: admin / admin. Включите «Сохранять анкету на этом устройстве», проверьте reload на синтетике и PDF.\n3. Добавьте свою подтверждённую рефлексию 5–10 строк (например REFLECTION.md): где ИИ помог/мешал, что делали сами, соответствие дизайну. Она не была предоставлена и не придумана агентом.\n4. Приложите итоговое видео до минуты со средой/моделью агента, локальным запуском и результатом. Видео в этом архиве нет.\n5. Коротко опишите проверенное и ограничения в комментарии формы сдачи.\n\nВключены public/ocr и public/pdfjs — необходимые runtime-ресурсы и лицензии; это не node_modules/скачанные веса. Не включены зависимости, dist/build, .env/секреты, browser storage/личные файлы, модели/кэши, эксперименты, старые zip и исходные DOCX задания.\n\nВход — локальная заглушка. Опубликованные admin/admin не являются секретом или настоящей защитой данных. Сохранение анкеты без шифрования, по явному согласию.\n`;
fs.writeFileSync(path.join(destination,'SUBMISSION-CHECKLIST.md'),note);files.push('SUBMISSION-CHECKLIST.md');
fs.mkdirSync(path.dirname(output),{recursive:true});
execFileSync('zip',['-X','-q','-r',output,folder],{cwd:stage,stdio:'inherit'});
execFileSync('unzip',['-tq',output],{stdio:'inherit'});
const runtime={};for(const relative of files.filter(f=>f.startsWith('src'+path.sep)||f.startsWith('public'+path.sep)||f.startsWith('scripts'+path.sep)||['package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','vite.config.ts','index.html','prompt-lab.html','.nvmrc'].includes(f)))runtime[relative]=crypto.createHash('sha256').update(fs.readFileSync(path.join(destination,relative))).digest('hex');
const result={archive:output,bytes:fs.statSync(output).size,fileCount:files.length,sha256:crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex'),privateContentHeuristicFindings:findings,missingSubmissionArtifacts:['User-approved reflection (5–10 lines)','Final video (up to one minute)'],runtimeHashes:runtime};
fs.writeFileSync(output+'.manifest.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({archive:output,bytes:result.bytes,fileCount:files.length,sha256:result.sha256,privateContentHeuristicFindings:findings,missingSubmissionArtifacts:result.missingSubmissionArtifacts},null,2));
fs.rmSync(stage,{recursive:true,force:true});
