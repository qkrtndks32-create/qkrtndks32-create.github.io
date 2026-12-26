// 구글 로그인과 드라이브 읽기. 드라이브에는 GET 요청만 보낸다.
import { clientId } from './config.js';
import { check, readBackup } from './data.js';

const scope = 'https://www.googleapis.com/auth/drive.file';
const folderType = 'application/vnd.google-apps.folder';
const tokenKey = 'deposits-token', stateKey = 'deposits-state';
const quote = value => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

export class LoginNeeded extends Error {}
export const ready = () => !!clientId;

export function login() {
  const state = crypto.randomUUID();
  sessionStorage.setItem(stateKey, state);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: location.origin + location.pathname, response_type: 'token', scope, state });
  location.assign(url);
}

// 구글에서 돌아온 주소의 토큰을 받고 주소창에서 지운다. 토큰은 앱을 닫으면 사라진다.
export function finishLogin() {
  if (location.hash.length < 2) return false;
  const result = new URLSearchParams(location.hash.slice(1));
  if (!result.has('state')) return false;
  history.replaceState(null, '', location.pathname);
  const expected = sessionStorage.getItem(stateKey);
  sessionStorage.removeItem(stateKey);
  if (!expected || result.get('state') !== expected) throw Error('로그인을 확인하지 못했습니다. 다시 로그인해 주세요.');
  if (result.has('error')) throw Error('로그인이 취소되었습니다.');
  if (!(result.get('scope') || '').split(' ').includes(scope)) throw Error('구글 드라이브 권한을 허용해야 입금 목록을 볼 수 있습니다.');
  sessionStorage.setItem(tokenKey, JSON.stringify({ value: result.get('access_token'), expires: Date.now() + Number(result.get('expires_in')) * 1000 }));
  return true;
}

function token() {
  const saved = JSON.parse(sessionStorage.getItem(tokenKey) || 'null');
  if (!saved || saved.expires < Date.now() + 60000) throw new LoginNeeded();
  return saved.value;
}
export function forget() { sessionStorage.removeItem(tokenKey); }

async function get(route, query) {
  const url = new URL(route, 'https://www.googleapis.com/drive/v3/');
  url.search = new URLSearchParams(query);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token()}` }, cache: 'no-store' });
  if (response.status === 401) { forget(); throw new LoginNeeded(); }
  if (!response.ok) throw Error(`구글 드라이브를 읽지 못했습니다. (${response.status})`);
  return response;
}
async function find(parent, extra, options = {}) {
  const response = await get('files', { q: `${quote(parent)} in parents and trashed = false and ${extra}`, fields: 'files(id,name,createdTime,modifiedTime)', pageSize: 100, ...options });
  return (await response.json()).files || [];
}
async function folder(parent, name) {
  const found = await find(parent, `name = ${quote(name)} and mimeType = ${quote(folderType)}`);
  if (found.length > 1) throw Error(`구글 드라이브에 '${name}' 폴더가 여러 개 있습니다.`);
  return found[0]?.id;
}
const content = async file => (await get('files/' + encodeURIComponent(file.id), { alt: 'media' })).arrayBuffer();

export async function load() {
  const root = await folder('root', '빌딩 매니저');
  if (!root) return null;
  async function latest(kind, name) {
    const parent = await folder(root, name);
    if (!parent) return null;
    const file = (await find(parent, `mimeType = 'application/zip'`, { orderBy: 'createdTime desc' })).find(f => f.name.startsWith(name + '_') && f.name.endsWith('.zip'));
    return file ? { saved: file.createdTime, value: await readBackup(await content(file), kind) } : null;
  }
  async function shared() {
    const parent = await folder(root, '공통데이터');
    const [file] = parent ? await find(parent, `name = '공통데이터.json'`) : [];
    return file ? check(JSON.parse(new TextDecoder().decode(await content(file))), 'common') : null;
  }
  const [rent, fee, common] = await Promise.all([latest('rent', '월세'), latest('fee', '관리비'), shared()]);
  return rent || fee ? { rent, fee, common } : null;
}
