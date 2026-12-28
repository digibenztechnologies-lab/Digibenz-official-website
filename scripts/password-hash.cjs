const crypto=require('node:crypto');
if(!process.stdin.isTTY){console.error('Run in an interactive terminal.');process.exit(1)}
const readline=require('node:readline');
const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:true});
process.stdout.write('Enter a new admin password (input hidden): ');
rl._writeToOutput=()=>{};
rl.question('',p=>{rl.close();process.stdout.write('\n');if(p.length<14){console.error('Use at least 14 characters.');process.exitCode=1;return}const salt=crypto.randomBytes(16).toString('hex');console.log('scrypt$'+salt+'$'+crypto.scryptSync(p,salt,64).toString('hex'))});
