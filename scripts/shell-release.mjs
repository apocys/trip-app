import {refreshShell,verifyShell} from './shell-release-lib.mjs';
if(process.argv.length!==3||!['refresh','verify'].includes(process.argv[2]))throw Error('Usage: node scripts/shell-release.mjs refresh|verify');
console.log('Shell release:',await(process.argv[2]==='refresh'?refreshShell:verifyShell)(process.cwd()));
