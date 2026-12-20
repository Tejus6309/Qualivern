const inflight=new Map();
export function apiRequest(path,body,options={}) {
  if(body!==undefined){inflight.clear();return perform(path,body,options).finally(()=>inflight.clear());}
  if(options.signal)return perform(path,body,options);
  if(inflight.has(path))return inflight.get(path);
  const pending=perform(path,body,options).finally(()=>{if(inflight.get(path)===pending)inflight.delete(path);});
  inflight.set(path,pending);return pending;
}
async function perform(path,body,options) {
  const controller=new AbortController();
  const signal=controller.signal;
  const cancel=()=>controller.abort();
  if(options.signal?.aborted)cancel();else options.signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>controller.abort(),body===undefined ? 20000 : ['/match','/career-advice','/career-profile'].includes(path)?180000:120000);
  try {
    const response = await fetch(path, body === undefined ? {signal} : {
      signal,
      method: 'POST', headers: { 'X-Resume-Matcher': '1' }, body,
    });
    if (!response.ok) {
      if (response.status === 401 && !['/login', '/register','/auth-recover','/auth-reset','/auth-resend'].includes(path)) window.dispatchEvent(new Event('session-ended'));
      const message = response.headers.get('Content-Type')?.startsWith('text/plain') ? (await response.text()).slice(0,500) : 'The service is unavailable. Please try again.';
      throw new Error(message === 'Could not read or write a local file. Check the project folder.'
        ? 'Could not read or write the requested file. Please try again.' : message || 'The request failed.');
    }
    if(response.headers.get('Content-Type')?.startsWith('text/html'))throw new Error('Unexpected server response. Please reload.');
    return response.headers.get('Content-Type')?.startsWith('application/json') ? await response.json() : await response.text();
  } catch(error) {
    if(options.signal?.aborted)throw new Error('Stopped waiting. The server may still finish; check saved history before retrying.');
    if(signal.aborted || error instanceof TypeError)throw new Error(body===undefined?'Unable to connect. Check your connection and retry.':'Could not confirm the result. Check your saved data before retrying.');
    if(error instanceof SyntaxError)throw new Error('Incomplete server response. Please refresh.');
    throw error;
  } finally {
    clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);
  }
}
