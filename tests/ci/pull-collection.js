// Kéo collection mới nhất từ Postman (qua Postman API) về tests/postman/, để pipeline chạy đúng bản bạn vừa sửa trong Postman.
//
// - Không có POSTMAN_API_KEY  -> giữ nguyên file collection đang nằm trong repo (không lỗi).
// - Có POSTMAN_API_KEY        -> tìm collection theo tên và ghi đè file. Lỗi (sai khóa, không thấy collection) -> dừng với mã lỗi.
//
// Biến môi trường:
//   POSTMAN_API_KEY         (secret) khóa API Postman
//   POSTMAN_COLLECTION_NAME tên collection, mặc định "Fitshoes_API_Testing"
//   POSTMAN_API_BASE        mặc định https://api.getpostman.com (chỉ đổi khi thử nghiệm)
const fs = require('fs');
const path = require('path');

const KEY = process.env.POSTMAN_API_KEY;
const NAME = process.env.POSTMAN_COLLECTION_NAME || 'Fitshoes_API_Testing';
const BASE = process.env.POSTMAN_API_BASE || 'https://api.getpostman.com';
const OUT = path.join(__dirname, '..', 'postman', 'Fitshoes_API_Testing.postman_collection.json');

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
    console.log('Không có POSTMAN_API_KEY: dùng file collection trong repo (tests/postman/).');
    return;
  }
  const list = await api('/collections');
  const matches = (list.collections || []).filter((c) => c.name === NAME);
  if (!matches.length) {
    throw new Error(`Không tìm thấy collection tên "${NAME}" trong tài khoản Postman. Tên có đúng không?`);
  }
  // Nếu trùng tên, lấy bản sửa gần nhất
  matches.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const chosen = matches[0];
  if (matches.length > 1) console.log(`Cảnh báo: có ${matches.length} collection trùng tên "${NAME}", dùng bản sửa gần nhất.`);

  const full = await api('/collections/' + chosen.uid);
  const col = full.collection;
  if (!col || !Array.isArray(col.item)) throw new Error('Dữ liệu collection nhận về không hợp lệ.');

  // Đếm request để báo cáo
  let n = 0;
  (function walk(items) { for (const it of items) { if (it.item) walk(it.item); else n++; } })(col.item);
  if (n === 0) throw new Error('Collection kéo về không có request nào, bỏ qua để tránh ghi đè bằng bản rỗng.');

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(col, null, 2));
  console.log(`Đã kéo collection "${NAME}" từ Postman: ${n} request (cập nhật lần cuối: ${chosen.updatedAt || 'không rõ'}).`);
})().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
