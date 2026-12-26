// Runs the shared scenarios against a trusted local MapNow adapter once implemented.
// node run-connected.mjs ./mapnow-adapter.mjs S02
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runScenario } from './studio-runner.mjs';
const [path,id] = process.argv.slice(2);
if (!path) {
  console.error('Supply the path to the built MapNow test adapter module. No platform run was attempted.');
  process.exit(2);
}
const { default: adapter } = await import(pathToFileURL(resolve(path)).href);
const scenarios=JSON.parse(await readFile(new URL('./scenarios.json',import.meta.url),'utf8'));
const chosen = scenarios.filter(s=>!id||id===s.id);
if (!chosen.length) throw new Error('Unknown scenario ID');
for(const s of chosen){
  const result=await runScenario(s,adapter,{signal:AbortSignal.timeout(1200000)});
  console.log(JSON.stringify(result));
  if(result.status!=='passed') process.exitCode=1;
}
