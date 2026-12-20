export async function apiRequest(path, body) {
  const controller=new AbortController();
  const signal=controller.signal;
  const timer=setTimeout(()=>controller.abort(),body===undefined ? 20000 : 120000);
  try {
    const response = await fetch(path, body === undefined ? {signal} : {
      signal,
      method: 'POST', headers: { 'X-Resume-Matcher': '1' }, body,
    });
    if (!response.ok) {
      if (response.status === 401 && !['/login', '/register'].includes(path)) window.dispatchEvent(new Event('session-ended'));
      const message = response.headers.get('Content-Type')?.startsWith('text/plain') ? (await response.text()).slice(0,500) : 'The service is unavailable. Please try again.';
      throw new Error(message === 'Could not read or write a local file. Check the project folder.'
        ? 'Could not read or write the requested file. Please try again.' : message || 'The request failed.');
    }
    if(response.headers.get('Content-Type')?.startsWith('text/html'))throw new Error('Unexpected server response. Please reload.');
    return response.headers.get('Content-Type')?.startsWith('application/json') ? await response.json() : await response.text();
  } catch(error) {
    if(signal.aborted || error instanceof TypeError)throw new Error(body===undefined?'Unable to connect. Check your connection and retry.':'Could not confirm the result. Check your saved data before retrying.');
    if(error instanceof SyntaxError)throw new Error('Incomplete server response. Please refresh.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
