// Local contract and data checks. These do not exercise a deployed application.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as read, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { runScenario, validateScenario, compareChecks } from './studio-runner.mjs';
const file=p=>fileURLToPath(new URL(p,import.meta.url));
const json=p=>JSON.parse(read(file(p),'utf8'));
const catalogue=json('fixtures/catalogue.json'), scenarios=json('scenarios.json');
const sub=(id,name)=>'fixtures/'+id+'/'+name;
const info=id=>json(sub(id,'case.json'));
const db=id=>new DatabaseSync(file(sub(id,id+'.gpkg')),{readOnly:true});
const near=(x,y)=>assert.ok(Math.abs(x-y)<0.01, String(x)+' differs from '+String(y));
// Reference arithmetic only for this kit's simple, single-ring, little-endian test polygons.
function ring(row) {
  const b=Buffer.from(row.geom);
  assert.equal(b.subarray(0,2).toString(),'GP');
  assert.equal(b[3],3);
  assert.equal(b[40],1);
  assert.equal(b.readUInt32LE(41),3);
  assert.equal(b.readUInt32LE(45),1);
  const n=b.readUInt32LE(49);
  const pts=Array.from({length:n},(_,i)=>[b.readDoubleLE(53+16*i),b.readDoubleLE(61+16*i)]);
  assert.deepEqual(pts[0],pts.at(-1));
  return pts;
}
function area(points){
  const [a,b]=points[0];
  return Math.abs(points.slice(1).reduce((sum,[x,y],i)=>
    sum+(points[i][0]-a)*(y-b)-(x-a)*(points[i][1]-b),0))/2;
}
function rectangle(row){
  const v=ring(row),xs=v.map(p=>p[0]),ys=v.map(p=>p[1]);
  const r=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  near(area(v),(r[2]-r[0])*(r[3]-r[1]));
  return r;
}
function common(a,b){
  return Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*
    Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
}
test('six self-contained GeoPackages, consistent CRS and valid example file references',()=>{
  assert.equal(catalogue.cases.length,6);
  for(const c of catalogue.cases){
    const x=db(c.id);
    try {
      assert.equal(x.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
      const layers=x.prepare('SELECT table_name,srs_id FROM gpkg_geometry_columns').all();
      for(const key of ['site','works_a','survey_extent','vegetation','parcels','roads','drainage']){
        assert.ok(layers.some(l=>l.table_name===key));
      }
      assert.ok(layers.every(l=>'EPSG:'+l.srs_id===info(c.id).source_crs));
      assert.equal(info(c.id).dataset_kind,'synthetic');
      assert.ok(existsSync(file('fixtures/'+c.background)));
      for(const [rev,v] of Object.entries(info(c.id).expectations)){
        assert.match(rev,/^[ABC]$/);
        const row=x.prepare('SELECT geom FROM works_'+rev.toLowerCase()).get();
        near(area(ring(row)),v.selected_works_m2);
      }
    } finally { x.close(); }
  }
});
test('14 reviewed scripts, 55 steps and 138 assertions, with no external step files',()=>{
  assert.equal(new Set(scenarios.map(s=>s.id)).size,14);
  assert.equal(scenarios.flatMap(s=>s.steps).length,55);
  assert.equal(scenarios.flatMap(s=>s.steps.flatMap(t=>t.checks)).length,138);
  for(const s of scenarios){
    validateScenario(s);
    assert.ok(catalogue.cases.some(c=>c.id===s.caseId));
    for(const step of s.steps) if(step.input.file)assert.ok(existsSync(file('fixtures/'+step.input.file)));
  }
});
for(const id of ['MN00','KB03','WG02','TV05','EX04'])test(id+' area and coverage from raw synthetic coordinates',()=>{
  const x=db(id);
  try{
    const survey=rectangle(x.prepare('SELECT geom FROM survey_extent').get());
    const classes=x.prepare('SELECT geom,class_code FROM vegetation').all().map(r=>[r.class_code,rectangle(r)]);
    for(let i=0;i<classes.length;i++)for(const other of classes.slice(i+1))near(common(classes[i][1],other[1]),0);
    for(const [rev,v] of Object.entries(info(id).expectations)){
      assert.match(rev,/^[ABC]$/);
      const f=rectangle(x.prepare('SELECT geom FROM works_'+rev.toLowerCase()).get());
      const gap=common(f,f)-common(f,survey);
      near(gap,v.gap_m2);
      if(gap>0){assert.equal(v.overlap_m2,null);assert.equal(v.status,'HOLD_SURVEY_GAP');continue;}
      near(classes.reduce((a,[,c])=>a+common(c,f),0),v.overlap_m2);
      if(v.by_class_m2)for(const [name,g] of classes)near(common(f,g),v.by_class_m2[name]);
    }
    if(id==='MN00'){
      const a=rectangle(x.prepare('SELECT geom FROM works_a').get()), b=rectangle(x.prepare('SELECT geom FROM works_b').get());
      near(common(a,a)-common(a,b),3000);near(common(b,b)-common(a,b),3000);
      assert.equal(info(id).expectations.B.overlap_m2-info(id).expectations.A.overlap_m2,2400);
    }
    if(id==='EX04')assert.equal(x.prepare('SELECT count(*) n FROM parcels').get().n,4);
    if(id==='KB03')near(area(ring(x.prepare('SELECT geom FROM envelope').get())),11900);
    if(id==='TV05')assert.equal(info(id).expectations.B.overlap_m2-info(id).expectations.A.overlap_m2,-8500);
  }finally{x.close();}
});
test('PW01 hold and subsequent 500 square metre conflict inside the works',()=>{
  const x=db('PW01');
  try{
    const r=ring(x.prepare('SELECT geom FROM retention').get());
    const p=ring(x.prepare('SELECT geom FROM earthworks').get());
    // The test earthworks polygon is convex and counterclockwise.
    for(const [a,b] of r)for(let i=1;i<p.length;i++){
      const [u,v]=p[i-1],[w,z]=p[i];
      assert.ok((w-u)*(b-v)-(z-v)*(a-u)>=0);
    }
    near(area(r),500);assert.equal(info('PW01').expectations.A.overlap_m2,null);
  }finally{x.close();}
});
test('registration controls fit the 1 to 1000 synthetic page using the held-out check',()=>{
  const rows=read(file('fixtures/MN00/registration.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(a=>a.split(','));
  assert.equal(rows.filter(r=>r[1]==='fit').length,4);assert.equal(rows.filter(r=>r[1]==='check').length,1);
  for(const [,,x,y,e,n] of rows){ near(+x+389940,+e);near(+y+6459892,+n); }
});
test('search fixture admits two addresses and one precise lot plus plan',()=>{
  const a=catalogue.addressCandidates;
  assert.equal(a.filter(v=>v.address==='10 Example Road').length,2);
  assert.equal(a.filter(v=>v.lot==='1'&&v.plan==='T100').length,1);
});
test('a null hold must never compare equal to zero or an absent field',()=>{
  const c=[{path:'areas.overlapM2',value:null}];
  assert.ok(compareChecks(c,{areas:{overlapM2:null}})[0].pass);
  for(const observed of [{areas:{overlapM2:0}},{}, {areas:{}}])assert.ok(!compareChecks(c,observed)[0].pass);
});
test('the runner refuses a live scope, mismatched responses and arbitrary operations',async()=>{
  let calls=0;
  const adapter={begin:async()=>({kind:'live',runId:'r',projectId:'p'}),perform:async()=>{calls++}};
  assert.equal((await runScenario(scenarios[0],adapter)).status,'error');assert.equal(calls,0);
  adapter.begin=async()=>({kind:'synthetic',runId:'r',projectId:'p'});
  adapter.perform=async()=>({kind:'synthetic',runId:'r',projectId:'other'});
  assert.equal((await runScenario(scenarios[0],adapter)).status,'error');
  const bad=structuredClone(scenarios[0]);bad.steps[0].action='eval';
  assert.throws(()=>validateScenario(bad));
});
test('runner sends no answers, stops on failure and does not count an unimplemented adapter as success',async()=>{
  const scope={kind:'synthetic',runId:'r',projectId:'p'};let calls=0;
  const a={begin:async()=>scope,perform:async x=>{
    calls++;assert.equal(x.checks,undefined);return {...scope,observed:{bindings:{revision:'C'}}};
  }};
  assert.equal((await runScenario(scenarios[0],a)).status,'failed');assert.equal(calls,1);
  a.perform=async()=>{throw Object.assign(new Error(),{code:'NOT_IMPLEMENTED'})};
  assert.equal((await runScenario(scenarios[0],a)).status,'blocked');
});
test('runner can exercise an isolated one-step command and attach evidence',async()=>{
  const scope={kind:'synthetic',runId:'r',projectId:'p'};
  const one=structuredClone(scenarios[0]);one.steps=one.steps.slice(0,1);
  const r=await runScenario(one,{begin:async()=>scope,perform:async x=>({...scope,evidenceId:'test',
    observed:{bindings:{revision:x.input.revision}}})});
  assert.equal(r.status,'passed');assert.equal(r.steps[0].evidenceId,'test');
});
import { createMapNowAdapter } from './platform-adapter.mjs';
test('transport contract polls the same execution and sends no answers, scripts or input files',async()=>{
  const calls=[];
  const scope={projectId:'synthetic-project',runId:'execution',kind:'synthetic'};
  const step={...scope,stepIndex:1,action:'prepare'};
  const fake={schema(name){
    assert.equal(name,'api');
    return {rpc(method,{payload}){
      calls.push(method);
      for(const key of ['input','checks','expected','observed','file','sql','action'])assert.ok(!Object.hasOwn(payload,key));
      if(method==='begin_scenario')return {data:{...scope,version:1,caseId:'MN00',scenarioId:'S01'}};
      if(method==='start_scenario_step')return {data:{...step,state:'queued'}};
      if(method==='get_test_step')return {data:{...step,state:'observed',observed:{bindings:{revision:'A'}},evidenceId:'e1'}};
      if(method==='finish_scenario')return {data:{...scope,finalised:true,status:payload.clientStatus}};
      throw new Error('Unexpected RPC');
    }};
  }};
  const s=structuredClone(scenarios[0]);s.steps=s.steps.slice(0,1);
  const r=await runScenario(s,createMapNowAdapter(fake,{pollMs:1}));
  assert.equal(r.status,'passed');assert.equal(r.steps[0].evidenceId,'e1');
  assert.deepEqual(calls,['begin_scenario','start_scenario_step','get_test_step','finish_scenario']);
});
test('missing platform RPC cannot be reported as a working integration',async()=>{
  const fake={schema(){return {rpc(){return {error:{code:'PGRST202'}}}}}};
  const r=await runScenario(scenarios[0],createMapNowAdapter(fake));
  assert.equal(r.status,'blocked');
});
