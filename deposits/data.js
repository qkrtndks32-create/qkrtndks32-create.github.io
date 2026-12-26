// PC 프로그램(building-manager)이 드라이브에 저장한 bm-drive-v1 백업을 읽어 화면에 필요한 값만 남긴다.
const limit = 128 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });

async function inflate(packed, size) {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const result = new Uint8Array(size);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > size) { await reader.cancel(); throw Error('백업 파일을 읽을 수 없습니다.'); }
    result.set(value, offset);
    offset += value.length;
  }
  if (offset !== size) throw Error('백업 파일을 읽을 수 없습니다.');
  return result;
}

// 업무별 백업 ZIP에는 업무백업.json 하나만 들어 있다.
export async function readBackup(buffer, kind) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), end = bytes.length - 22;
  const bad = () => Error('백업 파일을 읽을 수 없습니다.');
  if (end < 46 || view.getUint32(end, true) !== 0x06054b50 || view.getUint16(end + 10, true) !== 1) throw bad();
  const entry = view.getUint32(end + 16, true);
  if (entry + 46 > end || view.getUint32(entry, true) !== 0x02014b50) throw bad();
  const method = view.getUint16(entry + 10, true), packedSize = view.getUint32(entry + 20, true), size = view.getUint32(entry + 24, true);
  const local = view.getUint32(entry + 42, true);
  if (size > limit || ![0, 8].includes(method) || local + 30 > entry) throw bad();
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  if (start + packedSize > entry) throw bad();
  const packed = bytes.subarray(start, start + packedSize);
  return check(JSON.parse(decoder.decode(method ? await inflate(packed, size) : packed)), kind);
}

export function check(value, kind) {
  if (value?.format !== 'bm-drive-v1' || value.kind !== kind || !value.buildings) throw Error('빌딩 매니저 백업 형식이 아닙니다. PC 프로그램과 앱의 버전을 확인하세요.');
  return value;
}

const unique = values => [...new Set(values.filter(Boolean))];

function rentRows(data, units) {
  return (data?.transactions || []).map(t => ({
    date: t.date, payer: t.payer, amount: t.amount,
    rooms: unique((t.allocations || []).map(a => units[a.unitId]?.room)),
    status: t.status === 'excluded' ? 'excluded' : t.status === 'matched' ? 'done' : 'check',
  }));
}

function feeRows(data) {
  const payments = (data?.payments || []).filter(p => !p.cancelled);
  const banks = data?.bankTransactions || [], ids = new Set(banks.map(t => t.id));
  return [
    ...banks.map(t => {
      const used = payments.filter(p => p.bankTransactionId === t.id), paid = used.reduce((sum, p) => sum + p.amount, 0);
      return { date: t.date, payer: t.payer, amount: t.amount, rooms: unique(used.map(p => p.room)), status: t.status === 'excluded' ? 'excluded' : paid >= t.amount ? 'done' : 'check' };
    }),
    // 은행 기록 없이 PC에서 직접 등록한 수납
    ...payments.filter(p => !ids.has(p.bankTransactionId)).map(p => ({ date: p.date, payer: p.payer, amount: p.amount, rooms: unique([p.room]), status: 'done' })),
  ];
}

export function summarize({ common, rent, fee }) {
  const ids = unique([common, rent, fee].flatMap(part => Object.keys(part?.buildings || {})));
  return ids.map(id => {
    const info = common?.buildings[id];
    const sort = rows => rows.filter(row => /^\d{4}-\d{2}-\d{2}/.test(row.date) && Number.isFinite(row.amount)).sort((a, b) => b.date.localeCompare(a.date));
    return { id, name: info?.building?.name || id, rent: sort(rentRows(rent?.buildings[id]?.data, info?.units || {})), fee: sort(feeRows(fee?.buildings[id]?.data)) };
  });
}
