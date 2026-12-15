// Đọc kết quả Newman (JSON) và ghi PASS/FAIL vào đúng dòng TC_xxx trong Testcase.xlsx.
// Dùng: node update-excel.js <newman-result.json> <Testcase.xlsx vào> <Testcase.xlsx ra>
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const [resultFile, inFile, outFile] = process.argv.slice(2);
if (!resultFile || !inFile || !outFile) {
  console.error('Cách dùng: node update-excel.js <newman-result.json> <vào.xlsx> <ra.xlsx>');
  process.exit(2);
}

const cellText = (c) => {
  const v = c && c.value;
  if (v == null) return '';
  if (typeof v === 'object') return v.richText ? v.richText.map((t) => t.text).join('') : (v.result != null ? String(v.result) : (v.text || ''));
  return String(v);
};

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const dateText = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;

(async () => {
  const run = JSON.parse(fs.readFileSync(resultFile, 'utf8')).run;
  // Gom kết quả theo mã TC (tên request có dạng "TC_001 - Tên")
  const byTc = {};
  for (const ex of run.executions) {
    const m = /^(TC_\d+)/.exec(ex.item.name);
    if (!m) continue; // bỏ qua SETUP
    const asserts = ex.assertions || [];
    const failed = asserts.filter((a) => a.error);
    const skipped = asserts.filter((a) => a.skipped);
    const total = asserts.length;
    let status;
    if (ex.requestError || failed.length) status = 'FAIL';
    else if (total > 0 && skipped.length === total) status = 'SKIP';
    else status = 'PASS';
    let note = `HTTP ${ex.response ? ex.response.code : 'không phản hồi'}; ${total - failed.length - skipped.length}/${total} assertion đạt`;
    if (failed.length) note += `; lỗi: ${failed.map((a) => a.error.message).join(' | ')}`;
    if (skipped.length) note += '; một phần bị bỏ qua (thiếu dịch vụ ngoài)';
    if (ex.requestError) note += `; lỗi gọi API: ${ex.requestError.message}`;
    byTc[m[1]] = { status, note };
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(inFile);
  const ws = wb.worksheets[0];
  // Cột: A Mã TC | I Kết quả thực tế | J Trạng thái | K Người thực hiện | L Ngày | M Ghi chú
  let updated = 0, skippedRows = 0, missing = [];
  ws.eachRow((row, r) => {
    if (r === 1) return;
    const id = cellText(row.getCell(1)).trim();
    const res = byTc[id];
    if (!res) return;
    if (res.status === 'SKIP') { skippedRows++; return; } // giữ nguyên kết quả cũ
    const old = cellText(row.getCell(13));
    const bug = /^\[BUG-[^\]]+\]\s*/.exec(old); // giữ lại mã lỗi đã ghi
    row.getCell(9).value = res.status;
    row.getCell(10).value = 'Đã thực hiện';
    if (!cellText(row.getCell(11)).trim()) row.getCell(11).value = 'Newman (tự động)'; // giữ tên người thực hiện ban đầu
    row.getCell(12).value = dateText;
    row.getCell(13).value = (bug ? bug[0] : '') + 'Tự động: ' + res.note;
    updated++;
  });
  const known = new Set(); ws.eachRow((row, r) => { if (r > 1) known.add(cellText(row.getCell(1)).trim()); });
  missing = Object.keys(byTc).filter((id) => !known.has(id));

  wb.calcProperties = { fullCalcOnLoad: true };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await wb.xlsx.writeFile(outFile);

  const vals = Object.values(byTc);
  console.log(`Newman: ${vals.length} test case (PASS ${vals.filter((v) => v.status === 'PASS').length}, FAIL ${vals.filter((v) => v.status === 'FAIL').length}, SKIP ${vals.filter((v) => v.status === 'SKIP').length})`);
  console.log(`Đã cập nhật ${updated} dòng trong Excel -> ${outFile}`);
  if (skippedRows) console.log(`Bỏ qua ${skippedRows} test case (thiếu dịch vụ ngoài), giữ kết quả cũ.`);
  if (missing.length) console.log(`CẢNH BÁO: có trong Postman nhưng chưa có trong Excel: ${missing.join(', ')}`);
  process.exit(vals.some((v) => v.status === 'FAIL') ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
