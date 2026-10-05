import {initializeGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';
const args=process.argv.slice(2);
if(args.length!==2||args[1]!=='--instances-stopped'){
 console.error('Usage: node scripts/init-google-venue-admissions.mjs /absolute/private-state/google-views.json --instances-stopped');process.exitCode=1;
}else if(await initializeGoogleVenueAdmissions(args[0])){
 console.log('Created separate private Google view-admission ledger. Configure positive limits; Google account quotas and restricted keys remain required.');
}else{console.error('Ledger was not created. Use an owned private directory; an existing file is never replaced or reset.');process.exitCode=1;}
