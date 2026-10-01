import {initializeProviderBudget} from '../server/provider-budget.mjs';
const filename=process.argv[2];
if(!filename||process.argv.length!==3) {
  console.error('Usage: node scripts/init-provider-budget.mjs /absolute/private-state/budget.json');process.exitCode=1;
} else if(await initializeProviderBudget(filename)) {
  console.log('Created private provider budget ledger. Calls remain disabled until positive caps and provider flags are configured.');
} else {
  console.error('Ledger was not created. Use an existing private directory owned by the app user. An existing ledger is never replaced; do not delete it to reset usage.');process.exitCode=1;
}
