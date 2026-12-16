// Đọc sheet API_Test trong Testcase.xlsx -> sinh collection Postman -> chạy bằng Newman -> ghi PASS/FAIL ngược vào Excel.
// Chạy một lần: npm test      Tự chạy lại mỗi khi lưu Excel: npm run watch
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const ExcelJS = require('exceljs');
const newman = require('newman');

const ROOT = path.join(__dirname, '..');
// File Excel cần test: truyền đường dẫn làm tham số (npm test -- "D:\file.xlsx"), mặc định là Testcase.xlsx cạnh thư mục này.
const fileArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const XLSX = fileArg ? path.resolve(fileArg) : path.join(ROOT, 'Testcase.xlsx');
const OUT = path.join(ROOT, 'output');
const SERVER = path.join(ROOT, '..', 'server');
const FIXTURES = path.join(__dirname, 'fixtures');
const MAIN_SHEET_INDEX = 1; // sheet đầu tiên: "Danh sách Test Case"
const NOTE_PREFIX = '[Auto] ';

// ---------- Excel ----------
function cellText(cell) {
  const v = cell && cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if (v.result !== undefined) return String(v.result);
    if (v.text !== undefined) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

async function readSheets() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(XLSX);
  const cfgWs = wb.getWorksheet('API_Config');
  const testWs = wb.getWorksheet('API_Test');
  if (!cfgWs || !testWs) throw new Error('Chưa có sheet API_Config / API_Test. Chạy: npm run init-sheets');
  const cfg = {};
  cfgWs.eachRow((row, n) => {
    if (n === 1) return;
    const k = cellText(row.getCell(1)).trim();
    if (k) cfg[k] = cellText(row.getCell(2)).trim();
  });
  const tests = [];
  testWs.eachRow((row, n) => {
    if (n === 1) return;
    const t = {
      row: n,
      code: cellText(row.getCell(1)).trim(),
      enabled: cellText(row.getCell(2)).trim().toUpperCase() !== 'N',
      name: cellText(row.getCell(3)).trim(),
      method: cellText(row.getCell(4)).trim().toUpperCase(),
      path: cellText(row.getCell(5)).trim(),
      auth: (cellText(row.getCell(6)).trim() || 'none').toLowerCase(),
      body: cellText(row.getCell(7)).trim(),
      status: cellText(row.getCell(8)).trim(),
      checks: cellText(row.getCell(9)).trim(),
      save: cellText(row.getCell(10)).trim(),
    };
    if (t.code && t.method && t.path) tests.push(t);
  });
  return { cfg, tests };
}

// ---------- Dữ liệu mẫu trong MongoDB ----------
function ensureFixtureFiles() {
  fs.mkdirSync(FIXTURES, { recursive: true });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  const small = path.join(FIXTURES, 'avatar.png');
  if (!fs.existsSync(small)) fs.writeFileSync(small, png);
  const txt = path.join(FIXTURES, 'note.txt');
  if (!fs.existsSync(txt)) fs.writeFileSync(txt, 'Đây không phải file ảnh.\n');
  const big = path.join(FIXTURES, 'big.png');
  if (!fs.existsSync(big)) fs.writeFileSync(big, Buffer.concat([png, Buffer.alloc(2.5 * 1024 * 1024)]));
}

async function setupFixtures(cfg) {
  const srvRequire = createRequire(path.join(SERVER, 'package.json'));
  const dotenv = srvRequire('dotenv');
  const envFile = path.join(SERVER, '.env');
  const env = fs.existsSync(envFile) ? dotenv.parse(fs.readFileSync(envFile)) : {};
  const mongoUri = cfg.mongoUri || env.MONGO_URI || 'mongodb://127.0.0.1:27017/fitshoes';
  process.env.JWT_SECRET = cfg.jwtSecret || env.JWT_SECRET || 'fitshoes-dev-jwt-secret';

  const mongoose = srvRequire('mongoose');
  const User = srvRequire('./models/User');
  const Product = srvRequire('./models/Product');
  const Order = srvRequire('./models/Order');
  const { createAccessToken } = srvRequire('./middleware/auth');
  const PasswordHasher = srvRequire('./PasswordHasher');

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  try {
    const hasher = new PasswordHasher(10);
    const userPassword = cfg.userPassword || 'Test@123456';
    const hash = await hasher.hashPassword(userPassword);

    // Xóa dữ liệu mẫu của lần chạy trước
    await User.deleteMany({ email: /^fx_.*@fitshoes\.local$/ });
    await Product.deleteMany({ title: /^FX_/ });
    await Order.deleteMany({ app_trans_id: /^FX_/ });

    // Admin owner: dùng tài khoản có sẵn, tạo mới nếu chưa có
    const adminEmail = (cfg.adminEmail || 'admin@example.com').toLowerCase();
    let admin = await User.findOne({ email: adminEmail });
    if (!admin) {
      admin = await User.create({
        name: 'FitShoes Admin', email: adminEmail, role: 'admin', canAccessAdmin: true,
        passwordHash: await hasher.hashPassword(cfg.adminPassword || 'Admin@123456'),
      });
    } else if (admin.role !== 'admin' || !admin.canAccessAdmin) {
      admin.role = 'admin'; admin.canAccessAdmin = true; await admin.save();
    }

    const mk = (key, extra = {}) => User.create({ name: `Fixture ${key}`, email: `fx_${key}@fitshoes.local`, passwordHash: hash, ...extra });
    const user = await mk('user');
    const user2 = await mk('user2');
    const granted = await mk('granted', { canAccessAdmin: true });
    const del = await mk('delete');

    const mkProduct = (n) => Product.create({
      title: `FX_${n}`, title_vi: `FX_${n}`, price: 1000000, brand: 'FitShoes', category: 'running', gender: 'unisex',
      inventory: [{ size: 40, quantity: 10 }, { size: 41, quantity: 0 }],
    });
    const product = await mkProduct('main');
    const productUpdate = await mkProduct('update');
    const productDelete = await mkProduct('delete');
    const order = await Order.create({ userId: String(user._id), items: [{ id: String(product._id), qty: 1 }], amount: 1000000, app_trans_id: `FX_${Date.now()}`, status: 'PENDING' });

    return {
      adminId: String(admin._id), adminToken: createAccessToken(admin),
      userId: String(user._id), userEmail: user.email, userPassword, userToken: createAccessToken(user),
      user2Id: String(user2._id), user2Token: createAccessToken(user2),
      grantedToken: createAccessToken(granted),
      deleteUserId: String(del._id),
      productId: String(product._id), productUpdateId: String(productUpdate._id), productDeleteId: String(productDelete._id),
      orderId: String(order._id),
    };
  } finally {
    await mongoose.disconnect();
  }
}

// ---------- Sinh collection ----------
const CHECK_RE = /^([\w.$\[\]-]+)\s+(not contains|contains|not exists|exists|is|==|!=|>=|<=|>|<)\s*(.*)$/;

function parseChecks(text) {
  return text.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean).map((line) => {
    const m = CHECK_RE.exec(line);
    if (!m) return { label: line, invalid: true };
    return { label: line, path: m[1], op: m[2], value: m[3].replace(/^"(.*)"$/, '$1') };
  });
}

function buildScript(t) {
  const allowed = t.status.split(/[|,\/ ]+/).map((s) => parseInt(s, 10)).filter(Number.isFinite);
  const checks = parseChecks(t.checks);
  const saves = t.save.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean).map((s) => {
    const [name, ...rest] = s.split('=');
    return { name: name.trim(), path: rest.join('=').trim() };
  });
  return `
const allowed = ${JSON.stringify(allowed)};
const checks = ${JSON.stringify(checks)};
const saves = ${JSON.stringify(saves)};
let j; try { j = pm.response.json(); } catch (e) { j = undefined; }
const get = (p) => p.split('.').reduce((o, k) => (o === undefined || o === null) ? undefined : o[k], j);
const rv = (s) => pm.variables.replaceIn(String(s));
const show = (v) => v === undefined ? 'không có' : JSON.stringify(v);
if (allowed.length) pm.test('HTTP mong đợi ' + allowed.join('|'), () => {
  if (!allowed.includes(pm.response.code)) throw new Error('HTTP thực tế ' + pm.response.code + ', mong đợi ' + allowed.join('|'));
});
checks.forEach((c) => pm.test(c.label, () => {
  if (c.invalid) throw new Error('Điều kiện không hiểu được: ' + c.label);
  const v = get(c.path), e = rv(c.value);
  const has = v !== undefined && v !== null;
  const fail = () => { throw new Error('thực tế: ' + show(v)); };
  switch (c.op) {
    case '==': if (String(v) !== e) fail(); break;
    case '!=': if (String(v) === e) fail(); break;
    case 'contains': if (!has || !String(v).includes(e)) fail(); break;
    case 'not contains': if (has && String(v).includes(e)) fail(); break;
    case '>': if (!(Number(v) > Number(e))) fail(); break;
    case '<': if (!(Number(v) < Number(e))) fail(); break;
    case '>=': if (!(Number(v) >= Number(e))) fail(); break;
    case '<=': if (!(Number(v) <= Number(e))) fail(); break;
    case 'exists': if (!has) fail(); break;
    case 'not exists': if (has) fail(); break;
    case 'is':
      if (e === 'array') { if (!Array.isArray(v)) fail(); }
      else if (e === 'lowercase') { if (typeof v !== 'string' || v !== v.toLowerCase() || v !== v.trim()) fail(); }
      else if (e === 'object') { if (!has || typeof v !== 'object' || Array.isArray(v)) fail(); }
      else if (typeof v !== e) fail();
      break;
  }
}));
saves.forEach((s) => { const v = get(s.path); if (v !== undefined) pm.collectionVariables.set(s.name, v); });
`.trim();
}

function buildBody(t) {
  if (!t.body) return undefined;
  if (/^form:/i.test(t.body)) {
    const parts = t.body.replace(/^form:/i, '').split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
    return {
      mode: 'formdata',
      formdata: parts.map((p) => {
        const i = p.indexOf('=');
        const key = p.slice(0, i).trim(), val = p.slice(i + 1).trim();
        return val.startsWith('@')
          ? { key, type: 'file', src: path.join(__dirname, val.slice(1)) }
          : { key, type: 'text', value: val };
      }),
    };
  }
  return { mode: 'raw', raw: t.body, options: { raw: { language: 'json' } } };
}

const TOKEN_VAR = { user: 'userToken', user2: 'user2Token', admin: 'adminToken', granted: 'grantedToken' };

function buildCollection(cfg, tests, fixtures) {
  const vars = { baseUrl: cfg.baseUrl || 'http://localhost:8081/api', ...fixtures };
  Object.entries(cfg).forEach(([k, v]) => { if (!(k in vars) && v) vars[k] = v; });
  return {
    info: {
      name: 'Fitshoes_API_Testing (sinh tự động từ Testcase.xlsx)',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: Object.entries(vars).map(([key, value]) => ({ key, value: String(value) })),
    item: tests.map((t) => {
      const header = [];
      if (t.auth === 'invalid') header.push({ key: 'Authorization', value: 'Bearer invalid.token.value' });
      else if (TOKEN_VAR[t.auth]) header.push({ key: 'Authorization', value: `Bearer {{${TOKEN_VAR[t.auth]}}}` });
      const body = buildBody(t);
      return {
        name: `${t.code} - ${t.name}`,
        request: { method: t.method, header, body, url: `{{baseUrl}}${t.path.startsWith('/') ? '' : '/'}${t.path}` },
        event: [{ listen: 'test', script: { type: 'text/javascript', exec: buildScript(t).split('\n') } }],
      };
    }),
  };
}

// ---------- Chạy Newman ----------
function runNewman(collection) {
  const results = {};
  const get = (item) => {
    const code = item.name.split(' - ')[0];
    return (results[code] = results[code] || { code, name: item.name, status: null, failures: [], asserts: 0, error: null });
  };
  return new Promise((resolve, reject) => {
    newman.run({
      collection, reporters: [], timeoutRequest: 30000, workingDir: __dirname, insecureFileRead: true,
    }, (err) => (err ? reject(err) : resolve(Object.values(results))))
      .on('request', (err, a) => { const r = get(a.item); if (err) r.error = err.message; else r.status = a.response.code; })
      .on('assertion', (err, a) => { const r = get(a.item); r.asserts++; if (err) r.failures.push(`${a.assertion}: ${err.message.replace(/^.*?: ?/, '') || err.message}`); })
      .on('script', (err, a) => { if (err) { const r = get(a.item); r.failures.push(`Lỗi script: ${err.message}`); } });
  });
}

// ---------- Ghi kết quả ngược vào Excel ----------
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };

async function writeBack(results) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(XLSX);
  const ws = wb.worksheets[MAIN_SHEET_INDEX - 1];
  const rowOf = {};
  ws.eachRow((row, n) => { const c = cellText(row.getCell(1)).trim(); if (/^TC_/i.test(c)) rowOf[c] = n; });
  let written = 0;
  for (const r of results) {
    const n = rowOf[r.code];
    if (!n) continue;
    const row = ws.getRow(n);
    row.getCell(9).value = r.verdict;
    row.getCell(10).value = 'Đã thực hiện';
    row.getCell(12).value = today();
    const oldNote = cellText(row.getCell(13));
    if (!oldNote || oldNote.startsWith(NOTE_PREFIX)) row.getCell(13).value = r.verdict === 'PASS' ? '' : NOTE_PREFIX + r.note;
    row.commit();
    written++;
  }
  await wb.xlsx.writeFile(XLSX);
  return written;
}

// ---------- Chương trình chính ----------
let selfWriteAt = 0;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  ensureFixtureFiles();
  if (!fs.existsSync(XLSX)) throw new Error(`Không tìm thấy file Excel: ${XLSX}`);
  console.log(`File Excel: ${XLSX}`);
  const { cfg, tests: all } = await readSheets();
  const tests = all.filter((t) => t.enabled);
  console.log(`Đọc Excel: ${all.length} dòng API_Test, ${tests.length} dòng bật.`);

  const baseUrl = cfg.baseUrl || 'http://localhost:8081/api';
  try { await fetch(baseUrl.replace(/\/api\/?$/, '') + '/api/ping', { signal: AbortSignal.timeout(5000) }); }
  catch { throw new Error(`Không kết nối được backend tại ${baseUrl}. Hãy bật MongoDB và backend (cd server && node server.js).`); }

  console.log('Tạo dữ liệu mẫu trong MongoDB...');
  const fixtures = await setupFixtures(cfg);
  const collection = buildCollection(cfg, tests, fixtures);
  fs.writeFileSync(path.join(OUT, 'collection.postman.json'), JSON.stringify(collection, null, 2));

  console.log(`Chạy ${tests.length} request bằng Newman...\n`);
  const raw = await runNewman(collection);
  const byCode = Object.fromEntries(raw.map((r) => [r.code, r]));

  const results = tests.map((t) => {
    const r = byCode[t.code] || { failures: [], status: null, error: 'Không chạy' };
    let verdict = 'PASS', note = '';
    if (r.error) { verdict = 'FAIL'; note = `Lỗi gửi request: ${r.error}`; }
    else if (r.failures.length) { verdict = 'FAIL'; note = r.failures.slice(0, 3).join(' | '); }
    return { code: t.code, name: t.name, verdict, note, status: r.status };
  });

  results.forEach((r) => console.log(`${r.verdict === 'PASS' ? 'PASS' : 'FAIL'}  ${r.code}  ${r.name}${r.note ? `\n        -> ${r.note}` : ''}`));
  const pass = results.filter((r) => r.verdict === 'PASS').length;
  console.log(`\nKết quả: ${pass} PASS, ${results.length - pass} FAIL / ${results.length} request.`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ chayLuc: new Date().toISOString(), results }, null, 2));

  try {
    selfWriteAt = Date.now();
    const n = await writeBack(results);
    selfWriteAt = Date.now();
    console.log(`Đã ghi kết quả vào ${n} dòng trong ${path.basename(XLSX)}.`);
  } catch (e) {
    console.error(`\nKhông ghi được ${path.basename(XLSX)} (${e.code || e.message}). Có thể file đang mở trong Excel: hãy đóng file rồi chạy lại.\nKết quả vẫn được lưu ở tests/output/ket-qua.json`);
    process.exitCode = 1;
  }
  return pass === results.length;
}

if (process.argv.includes('--watch')) {
  let running = false, timer = null;
  const trigger = () => {
    if (running || Date.now() - selfWriteAt < 4000) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      running = true;
      try { await main(); } catch (e) { console.error(e.message); }
      running = false;
      console.log('\nĐang theo dõi Testcase.xlsx... (lưu file Excel để chạy lại, Ctrl+C để dừng)');
    }, 2000);
  };
  fs.watch(XLSX, trigger);
  console.log('Chế độ theo dõi: chạy ngay một lần, sau đó chạy lại mỗi khi bạn lưu Testcase.xlsx.');
  trigger();
} else {
  main().then((ok) => process.exit(process.exitCode || (ok ? 0 : 1))).catch((e) => { console.error(e.message); process.exit(1); });
}
