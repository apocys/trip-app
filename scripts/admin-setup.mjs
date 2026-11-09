import {randomBytes} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {initializeAdmin} from '../server/admin-control.mjs';

const usage = 'Usage: node scripts/admin-setup.mjs --state-dir /absolute/private/admin\nOr: node scripts/admin-setup.mjs --state-dir /absolute/private/admin --generate --password-file /absolute/private/owner-password\nKeep the password file private and outside every public web root. Existing files are never replaced.';
const PUBLIC=fileURLToPath(new URL('../public',import.meta.url));
const BUILD_PUBLIC=fileURLToPath(new URL('../dist/public',import.meta.url));
function argumentsFor(args) {
  const allowed=new Set(['--state-dir','--generate','--password-file']);
  const values={};
  for(let i=0;i<args.length;i++){
    const key=args[i];if(!allowed.has(key)||Object.hasOwn(values,key))throw Error('usage');
    values[key]=key==='--generate'?true:args[++i];
    if(values[key]===undefined||typeof values[key]==='string'&&values[key].startsWith('--'))throw Error('usage');
  }
  if(typeof values['--state-dir']!=='string'||values['--generate']===true!==Object.hasOwn(values,'--password-file'))throw Error('usage');
  return {stateDir:values['--state-dir'],generate:values['--generate']===true,passwordFile:values['--password-file']};
}
async function hiddenPassword(label) {
  if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('tty');
  process.stdout.write(label);process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding('utf8');
  return new Promise((resolve,reject)=>{
    let value='';
    const finish=(error)=>{process.stdin.removeListener('data',read);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');error?reject(error):resolve(value);};
    const read=chunk=>{
      for(const character of chunk){
        if(character==='\u0003'){finish(Error('cancelled'));return;}
        if(character==='\r'||character==='\n'){finish(null);return;}
        if(character==='\u007f'||character==='\b')value=value.slice(0,-1);
        else if(character>=' '&&character!=='\u007f')value+=character;
        if(value.length>256){finish(Error('length'));return;}
      }
    };
    process.stdin.on('data',read);
  });
}
async function passwordDestination(filename) {
  if(typeof filename!=='string'||!path.isAbsolute(filename)||filename.includes('\0'))throw Error('path');
  const directory=path.dirname(filename),stat=await lstat(directory);
  if(typeof process.getuid!=='function'||!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o777)!==0o700)throw Error('directory');
  const resolved=await realpath(directory);
  for(const root of [PUBLIC,BUILD_PUBLIC]){
    let actual=path.resolve(root);try{actual=await realpath(root);}catch{}
    if(resolved===actual||resolved.startsWith(actual+path.sep))throw Error('public');
  }
  try{await lstat(filename);throw Error('exists');}catch(error){if(error.code!=='ENOENT')throw error;}
  return filename;
}
try {
  const options=argumentsFor(process.argv.slice(2));
  let password;
  if(options.generate){
    const filename=await passwordDestination(options.passwordFile);
    password=randomBytes(32).toString('base64url');
    const handle=await open(filename,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|(constants.O_NOFOLLOW??0),0o600);
    try{await handle.writeFile(password+'\n');await handle.sync();}finally{await handle.close();}
  }else{
    password=await hiddenPassword('New owner password (12–256 characters): ');
    if(password!==await hiddenPassword('Repeat owner password: '))throw Error('mismatch');
  }
  await initializeAdmin({stateDir:options.stateDir,password});
  console.log('Created private owner admin authentication and settings. Credentials were not printed. Set TRIP_ADMIN_STATE_DIR and the exact TRIP_ADMIN_ORIGIN, then restart the app.');
} catch {
  console.error('Admin setup was not completed. Check private directory permissions, use a matching 12–256 character password, and retain any existing files.\n'+usage);
  process.exitCode=1;
}
