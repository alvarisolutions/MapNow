// Supply an authenticated Supabase client. No service secret is used here.
// RPCs expect a single "payload" jsonb argument and return one JSON object.
// The backend resolves a reviewed step by execution ID and index. The browser
// does not submit instructions, fixture paths or expected answers to the server.
function fault(code) { return Object.assign(new Error(code), { code }); }
const delay=(ms,signal)=>new Promise((resolve,reject)=>{
  const done=()=>{signal?.removeEventListener('abort',abort);resolve()};
  const timer=setTimeout(done,ms);
  function abort(){clearTimeout(timer);reject(fault('CANCELLED'))}
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted) abort();
});
export function createMapNowAdapter(client, options={}) {
  if(!client?.schema) throw new TypeError('An authenticated Supabase client is required');
  const api=client.schema('api');
  const interval=options.pollMs??1500;
  const timeout=options.stepTimeoutMs??900000;
  const scopes=new Map();
  const call=async (name,payload,signal)=>{
    signal?.throwIfAborted();
    let query=api.rpc(name,{payload});
    if(signal && typeof query.abortSignal==='function') query=query.abortSignal(signal);
    const {data,error}=await query;
    if(error){
      if(['PGRST202','42883'].includes(error.code))throw fault('NOT_IMPLEMENTED');
      if(['42501','PGRST301'].includes(error.code))throw fault('AUTH_REQUIRED');
      throw fault('RPC_FAILED');
    }
    if(!data || typeof data!=='object' || Array.isArray(data))throw fault('INPUT_INVALID');
    return data;
  };
  const bound=(x,y)=>x?.kind==='synthetic' && x.runId===y.runId && x.projectId===y.projectId;
  const scopeFor=(x)=>{
    const scope=scopes.get(x.runId);
    if(!scope || !bound(scope,x))throw fault('INPUT_INVALID');
    return scope;
  };
  return {
    async begin({caseId,scenarioId,signal}) {
      const result=await call('begin_scenario',{scenarioId,caseId,version:1,requestId:crypto.randomUUID()},signal);
      if(result.kind!=='synthetic'||!result.runId||!result.projectId||result.caseId!==caseId||
         result.scenarioId!==scenarioId||result.version!==1)throw fault('INPUT_INVALID');
      const scope={kind:'synthetic',projectId:result.projectId,runId:result.runId};
      scopes.set(scope.runId,scope);
      return {...scope};
    },
    async perform(step) {
      const scope=scopeFor(step);
      if(!Number.isInteger(step.stepIndex)||step.stepIndex<1||step.stepIndex>30) throw fault('INPUT_INVALID');
      const payload={...scope,stepIndex:step.stepIndex};
      const deadline=Date.now()+timeout;
      let result=await call('start_scenario_step',payload,step.signal);
      while(true) {
        if(!bound(result,scope)||result.stepIndex!==step.stepIndex||result.action!==step.action)throw fault('INPUT_INVALID');
        if(result.state==='observed'){
          if(!result.evidenceId||!result.observed)throw fault('INPUT_INVALID');
          return {...scope,observed:result.observed,evidenceId:result.evidenceId};
        }
        if(result.state==='blocked') throw fault('DEPENDENCY_UNAVAILABLE');
        if(!['queued','running'].includes(result.state))throw fault('STEP_FAILED');
        if(Date.now()>=deadline)throw fault('TIMEOUT');
        await delay(interval,step.signal);
        result=await call('get_test_step',payload,step.signal);
      }
    },
    async finish(x) {
      const scope=scopeFor(x);
      try {
        const r=await call('finish_scenario',{...scope,clientStatus:x.status},AbortSignal.timeout(15000));
        if(!bound(r,scope) || r.finalised!==true || r.status!==x.status)throw fault('FINISH_FAILED');
      } finally { scopes.delete(x.runId); }
    }
  };
}
