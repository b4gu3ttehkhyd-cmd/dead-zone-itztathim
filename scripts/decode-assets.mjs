// Binary assets are stored base64-encoded (*.b64) in this repo; decode before build.
import fs from 'fs';
import path from 'path';
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.name.endsWith('.b64')){fs.writeFileSync(p.slice(0,-4),Buffer.from(fs.readFileSync(p,'utf8'),'base64'));fs.rmSync(p);console.log('decoded',p);}}}
walk('public');
