// Thêm sheet API_Config và API_Test vào Testcase.xlsx (chạy: npm run init-sheets).
// Chạy lại với --force để tạo lại hai sheet từ dữ liệu mẫu (xóa nội dung đã sửa trong hai sheet này).
const path = require('path');
const ExcelJS = require('exceljs');
const seed = require('./seed');

const fileArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const XLSX = fileArg ? path.resolve(fileArg) : path.join(__dirname, '..', 'Testcase.xlsx');
const force = process.argv.includes('--force');

const CONFIG_ROWS = [
  ['baseUrl', 'http://localhost:8081/api', 'Địa chỉ API của backend đang chạy'],
  ['adminEmail', 'admin@example.com', 'Email admin owner (trùng ADMIN_EMAIL trong server/.env)'],
  ['adminPassword', 'Admin@123456', 'Mật khẩu admin (trùng ADMIN_PASSWORD, mặc định Admin@123456)'],
  ['userPassword', 'Test@123456', 'Mật khẩu của các tài khoản user mẫu do công cụ tạo'],
  ['mongoUri', '', 'Để trống = lấy MONGO_URI trong server/.env'],
  ['jwtSecret', '', 'Để trống = lấy JWT_SECRET trong server/.env (phải trùng với backend đang chạy)'],
];

const TEST_HEADERS = [
  ['Mã TC', 10], ['Bật (Y/N)', 10], ['Tên request', 38], ['Method', 10], ['Đường dẫn (sau baseUrl)', 40],
  ['Đăng nhập (none/user/user2/admin/granted/invalid)', 22], ['Body (JSON hoặc form: field=@file)', 55],
  ['HTTP mong đợi', 14], ['Điều kiện kiểm tra (mỗi dòng một điều kiện)', 55], ['Lưu biến (tên = đường.dẫn)', 22],
];

function styleHeader(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5597' } };
  row.alignment = { vertical: 'middle', wrapText: true };
}

(async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(XLSX);

  for (const name of ['API_Config', 'API_Test']) {
    const old = wb.getWorksheet(name);
    if (old && !force) { console.log(`Sheet ${name} đã có, bỏ qua (dùng --force để tạo lại).`); continue; }
    if (old) wb.removeWorksheet(old.id);

    if (name === 'API_Config') {
      const ws = wb.addWorksheet('API_Config');
      ws.columns = [{ width: 18 }, { width: 38 }, { width: 80 }];
      ws.addRow(['Khóa', 'Giá trị', 'Ghi chú']);
      styleHeader(ws.getRow(1));
      CONFIG_ROWS.forEach((r) => ws.addRow(r));
    } else {
      const ws = wb.addWorksheet('API_Test', { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.columns = TEST_HEADERS.map(([, width]) => ({ width }));
      ws.addRow(TEST_HEADERS.map(([h]) => h));
      styleHeader(ws.getRow(1));
      seed.forEach((r) => ws.addRow(r));
      ws.eachRow((row, n) => {
        if (n > 1) row.alignment = { vertical: 'top', wrapText: true };
      });
    }
    console.log(`Đã tạo sheet ${name}.`);
  }

  try {
    await wb.xlsx.writeFile(XLSX);
    console.log('Đã lưu ' + path.basename(XLSX));
  } catch (e) {
    console.error(`Không ghi được ${path.basename(XLSX)} (${e.code || e.message}). Hãy đóng file trong Excel rồi chạy lại.`);
    process.exit(1);
  }
})();
