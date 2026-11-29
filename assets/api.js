// Paste the deployed URL of this project's Worker once, without a trailing slash.
export const AI_API_URL = 'https://frazeolab-api.gggulimmmm.workers.dev';
const key='frazeo-session';
export function session() {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}
export function setSession(value) {
  if(value) sessionStorage.setItem(key,JSON.stringify(value));
  else sessionStorage.removeItem(key);
}
export async function api(path,method='GET',data) {
  if(!AI_API_URL) throw new Error('Сервер проекта ещё не подключён. В демо доступны библиотека, книга и примеры заданий.');
  const headers={};
  if(data!==undefined) headers['Content-Type']='application/json';
  const token=session()?.token;
  if(token) headers.Authorization='Bearer '+token;
  let response;
  try {
    response=await fetch(AI_API_URL.replace(/\/$/,'')+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(24000)});
  } catch { throw new Error('Сервер не ответил. Проверьте соединение и повторите запрос.'); }
  const result=await response.json().catch(()=>({}));
  if(!response.ok) {
    if(response.status===401&&path!=='/login') setSession(null);
    throw new Error(result.error||'Не удалось выполнить запрос.');
  }
  return result;
}
