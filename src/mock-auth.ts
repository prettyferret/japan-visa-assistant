// Coursework-only UI simulation. This is not authentication or access control.
export const AUTH_KEY = "visa-helper.demo-session";
export function readDemoSession(): {signedIn:boolean;unavailable:boolean} {
  try {
    const raw=sessionStorage.getItem(AUTH_KEY);
    return {signedIn:raw===JSON.stringify({schemaVersion:1,profile:"demo"}),unavailable:false};
  } catch { return {signedIn:false,unavailable:true}; }
}
export function startDemoSession(): boolean {
  try {sessionStorage.setItem(AUTH_KEY,JSON.stringify({schemaVersion:1,profile:"demo"}));return true;}
  catch {return false;}
}
export function endDemoSession(): boolean {
  try {sessionStorage.removeItem(AUTH_KEY);return true;} catch {return false;}
}
