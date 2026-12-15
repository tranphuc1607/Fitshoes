// ĐỒNG BỘ collection từ Postman về file trong repo (chạy trên MÁY BẠN, không chạy trên GitHub).
//
// Mục đích: bạn soạn test trong Postman, chạy lệnh này để file tests/postman/*.json được cập nhật,
// rồi commit + push. GitHub Actions luôn chạy file JSON nằm trong repo (Git là nguồn duy nhất).
//
// Dùng:   cd tests && npm run sync
// Cần:    biến môi trường POSTMAN_API_KEY (khóa API Postman, đặt trên máy bạn, KHÔNG đưa vào repo)
//         POSTMAN_COLLECTION_NAME tên collection trong Postman (mặc định Fitshoes_API_Testing)
//         POSTMAN_API_BASE        chỉ đổi khi thử nghiệm
const fs = require('fs');
const path = require('path');

const KEY = process.env.POSTMAN_API_KEY;
const NAME = process.env.POSTMAN_COLLECTION_NAME || 'Fitshoes_API_Testing';
const BASE = process.env.POSTMAN_API_BASE || 'https://api.getpostman.com';
const OUT = path.join(__dirname, 'postman', 'Fitshoes_API_Testing.postman_collection.json');

// Các trường do Postman tự sinh, đổi theo thời điểm hoặc theo người dùng, làm lịch sử Git bị nhiễu và Newman không cần.
const NOISE = new Set(['id', 'uid', 'updatedAt', 'createdAt', 'lastUpdatedBy', 'owner', 'fork', 'lastRevision']);
const clean = (v) => {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) if (!NOISE.has(k)) o[k] = clean(v[k]);
    return o;
  }
  return v;
};

async function api(p) {
  const res = await fetch(BASE + p, { headers: { 'X-API-Key': KEY, Accept: 'application/json' } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Postman API ${p.split('?')[0]} trả về ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

(async () => {
  if (!KEY) {
    throw new Error('Chưa có biến môi trường POSTMAN_API_KEY. Xem hướng dẫn trong tests/README.md (mục "Thiết lập một lần").');
  }
  const list = await api('/collections');
  const matches = (list.collections || []).filter((c) => c.name === NAME);
  if (!matches.length) throw new Error(`Không tìm thấy collection tên "${NAME}" trong tài khoản Postman. Tên có đúng không?`);
  matches.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  if (matches.length > 1) console.log(`Cảnh báo: có ${matches.length} collection trùng tên "${NAME}", dùng bản sửa gần nhất.`);

  const full = await api('/collections/' + matches[0].uid);
  const col = full.collection;
  if (!col || !Array.isArray(col.item)) throw new Error('Dữ liệu collection nhận về không hợp lệ.');

  let n = 0;
  (function walk(items) { for (const it of items) { if (it.item) walk(it.item); else n++; } })(col.item);
  if (n === 0) throw new Error('Collection kéo về không có request nào, dừng để tránh ghi đè bằng bản rỗng.');

  // Cảnh báo nếu TC_094 (chatbot) trong Postman chưa có logic bỏ qua khi thiếu khóa Gemini: CI trên GitHub sẽ đỏ.
  const raw = JSON.stringify(col);
  if (/TC_094/.test(raw) && !/hasGemini/.test(raw)) {
    console.log('CẢNH BÁO: request TC_094 trong Postman chưa có đoạn kiểm tra hasGemini. Trên GitHub (không có khóa Gemini) test này sẽ LỖI.');
    console.log('          Mở TC_094 trong Postman > tab Tests > dán đoạn script trong tests/README.md (mục "TC_094").');
  }

  const text = JSON.stringify(clean(col), null, 2) + '\n';
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  if (old.trim() === text.trim()) {
    console.log(`Collection "${NAME}" (${n} request) không có gì thay đổi so với file trong repo.`);
    return;
  }
  fs.writeFileSync(OUT, text);
  console.log(`Đã cập nhật ${path.relative(process.cwd(), OUT)} từ Postman: ${n} request.`);
  console.log('Bước tiếp: git add . && git commit -m "Cập nhật test" && git push   (hoặc chạy dong-bo-postman.bat)');
})().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
