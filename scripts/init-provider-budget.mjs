import {initializeProviderBudget,migrateProviderBudget} from '../server/provider-budget.mjs';
const args=process.argv.slice(2),migration=args[0]==='--migrate',filename=migration?args[1]:args[0];
if(!filename||args.length!==(migration?3:1)||migration&&args[2]!=='--instances-stopped'){
 console.error('Usage: node scripts/init-provider-budget.mjs /absolute/private-state/budget.json\nMigration: node scripts/init-provider-budget.mjs --migrate /absolute/private-state/budget.json --instances-stopped\nStop every app instance before setup or migration; migration preserves all existing global usage.');process.exitCode=1;
}else if(await(migration?migrateProviderBudget(filename):initializeProviderBudget(filename,{fairness:true}))){
 console.log(migration?'Migrated private provider ledger to version2 fairness; existing global usage retained.':'Created private version2 provider fairness ledger. Calls remain disabled until positive caps and provider flags are configured.');
}else{
 console.error(migration?'Ledger was not migrated. Stop every app instance and use a valid private version1 ledger. Version2 is never migrated again or reset.':'Ledger was not created. Use an existing private directory owned by the app user. An existing ledger is never replaced; do not delete it to reset usage.');process.exitCode=1;
}
