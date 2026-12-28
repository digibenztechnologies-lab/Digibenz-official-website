const a=require('../../server/auth.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return a.send(res,405,{error:'Method not allowed'});
 if(!a.guard(req))return a.send(res,401,{error:'Please log in again'});
 const sha=req.query.sha;
 if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha))return a.send(res,400,{error:'Invalid commit'});
 const {VERCEL_API_TOKEN:token,VERCEL_PROJECT_ID:project,VERCEL_TEAM_ID:team}=process.env;
 if(!token||!project||!team)return a.send(res,200,{status:'unavailable'});
 try{
 const u=new URL('https://api.vercel.com/v6/deployments');u.searchParams.set('projectId',project);u.searchParams.set('teamId',team);u.searchParams.set('sha',sha);u.searchParams.set('limit','20');
 const r=await fetch(u,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error();const d=await r.json();
 const target=process.env.VERCEL_ENV==='production'?'production':'preview';
 const match=(d.deployments||[]).find(x=>(x.meta?.githubCommitSha===sha||x.gitSource?.sha===sha)&&((x.target||'preview')===target));
 if(!match)return a.send(res,200,{status:'queued'});
 const state=match.state||match.readyState;
 // READY confirms the build. Production alias verification is a separate step.
 let status=state==='ERROR'||state==='CANCELED'?'failed':state==='READY'?'ready':'building';
 if(status==='ready'&&target==='production'){
  const alias=await fetch('https://api.vercel.com/v4/aliases/digibenz.com?teamId='+encodeURIComponent(team),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  if(!alias.ok)status='ready_unverified';else {const info=await alias.json();status=((match.id||match.uid)&&(info.deploymentId===(match.id||match.uid)||info.deployment?.id===(match.id||match.uid)))?'live':'ready_unverified'}
 }
 return a.send(res,200,{status,url:match.url?'https://'+match.url:undefined});
 }catch{return a.send(res,503,{error:'Deployment status unavailable'})}
};
