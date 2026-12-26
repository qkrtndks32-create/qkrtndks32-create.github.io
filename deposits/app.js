import { LoginNeeded, finishLogin, forget, load, login, ready } from './drive.js';
import { summarize } from './data.js';

const $ = id => document.getElementById(id);
const cacheKey = 'deposits-list';
const won = value => value.toLocaleString('ko-KR') + '원';
const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const shift = (month, by) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7); };
const room = value => /\d$/.test(value) ? value + '호' : value;

let list = null, building = null, kind = 'rent', month = thisMonth();

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function say(text) { $('message').textContent = text; $('message').hidden = !text; }

function rowNode(row) {
  const item = element('li', undefined, row.status), who = element('div');
  who.append(element('b', row.payer || '이름 없음'));
  const label = [row.rooms.map(room).join(', '), row.status === 'check' ? '확인 필요' : row.status === 'excluded' ? '제외' : ''].filter(Boolean).join(' · ');
  if (label) who.append(element('small', label, row.status));
  item.append(who, element('span', won(row.amount)));
  return item;
}

function render() {
  $('login').hidden = !!list || !ready();
  $('viewer').hidden = !list;
  $('building').hidden = !list || list.buildings.length < 2;
  if (!list) return;
  const current = list.buildings.find(b => b.id === building) || list.buildings[0];
  $('building').replaceChildren(...list.buildings.map(b => { const option = element('option', b.name); option.value = b.id; option.selected = b === current; return option; }));
  for (const button of document.querySelectorAll('[data-kind]')) button.setAttribute('aria-pressed', button.dataset.kind === kind);
  const all = current?.[kind] || [], rows = all.filter(row => row.date.startsWith(month)), counted = rows.filter(row => row.status !== 'excluded');
  const [year, number] = month.split('-');
  $('month').textContent = `${year}년 ${+number}월`;
  $('previous').disabled = !all.some(row => row.date.slice(0, 7) < month);
  $('next').disabled = month >= thisMonth();
  $('count').textContent = `입금 ${counted.length}건`;
  $('total').textContent = won(counted.reduce((sum, row) => sum + row.amount, 0));
  const nodes = [];
  let day = '', group;
  for (const row of rows) {
    const date = row.date.slice(0, 10);
    if (date !== day) {
      day = date; group = element('ul');
      nodes.push(element('h3', new Date(date + 'T00:00:00Z').toLocaleDateString('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' })), group);
    }
    group.append(rowNode(row));
  }
  $('list').replaceChildren(...(nodes.length ? nodes : [element('p', '이 달에는 입금이 없습니다.', 'empty')]));
  const saved = list.saved[kind];
  $('saved').textContent = saved ? `PC에서 ${new Date(saved).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })}에 저장한 내용입니다.` : `PC에서 구글 드라이브에 저장한 ${kind === 'rent' ? '월세' : '관리비'} 자료가 없습니다.`;
}

async function refresh() {
  say('불러오는 중입니다…');
  $('refresh').disabled = true;
  try {
    const parts = await load();
    if (!parts) { say('구글 드라이브에 저장된 입금 자료가 없습니다. PC 프로그램의 구글 드라이브 업데이트에서 월세와 관리비를 저장하고, 같은 구글 계정인지 확인하세요.'); return; }
    list = { saved: { rent: parts.rent?.saved, fee: parts.fee?.saved }, buildings: summarize({ common: parts.common, rent: parts.rent?.value, fee: parts.fee?.value }) };
    // 다음에 열 때 로그인 없이 바로 보이도록 화면에 쓰는 값만 이 기기에 남긴다.
    try { localStorage.setItem(cacheKey, JSON.stringify(list)); } catch { localStorage.removeItem(cacheKey); }
    say('');
  } catch (error) {
    if (error instanceof LoginNeeded) { login(); return; }
    say(error instanceof TypeError ? '인터넷 연결을 확인하고 다시 시도하세요.' : error.message);
  } finally { $('refresh').disabled = false; render(); }
}

$('login-button').onclick = login;
$('refresh').onclick = refresh;
$('logout').onclick = () => { forget(); localStorage.removeItem(cacheKey); list = null; say(''); render(); };
$('previous').onclick = () => { month = shift(month, -1); render(); };
$('next').onclick = () => { month = shift(month, 1); render(); };
$('building').onchange = event => { building = event.target.value; render(); };
for (const button of document.querySelectorAll('[data-kind]')) button.onclick = () => { kind = button.dataset.kind; render(); };

try { list = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch { localStorage.removeItem(cacheKey); }
if (!ready()) say('구글 로그인 등록이 아직 끝나지 않아 사용할 수 없습니다.');
render();
try { if (finishLogin()) refresh(); } catch (error) { say(error.message); }
