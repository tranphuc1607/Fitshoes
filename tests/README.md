# Kiểm thử API FitShoes tự động (Postman + Newman + GitHub Actions)

**Nguyên tắc: collection nằm trong Git và là nguồn duy nhất.** GitHub Actions chỉ chạy file
`tests/postman/Fitshoes_API_Testing.postman_collection.json` nằm trong repo, cùng commit thì luôn cùng kết quả.
Postman là công cụ để soạn và thử test, không tham gia lúc chạy tự động.

## Luồng làm việc

```
Soạn test trong Postman  →  đồng bộ về file trong repo  →  git commit + push
   →  GitHub Actions: khởi động MongoDB + backend  →  Newman chạy toàn bộ collection
   →  báo xanh/đỏ  →  ghi kết quả vào Excel  →  đính kèm báo cáo
```

Pipeline (`.github/workflows/api-test.yml`) chạy khi: push, pull request, mỗi đêm 02:00 (giờ VN) và khi bấm **Run workflow**.

## Thiết lập một lần (trên máy bạn)

Để không phải export tay, dùng công cụ đồng bộ `npm run sync` (hoặc `dong-bo-postman.bat`).

1. Postman → ảnh đại diện → *Settings* → *Account Settings* → *API keys* → *Generate API Key*. Sao chép khóa (bắt đầu bằng `PMAK-`).
2. Đặt khóa vào biến môi trường **trên máy bạn** (chỉ làm một lần), trong PowerShell:
   ```
   setx POSTMAN_API_KEY "PMAK-dán-khóa-vào-đây"
   ```
   Mở lại cửa sổ PowerShell để biến có hiệu lực.
3. Collection trong Postman phải tên đúng `Fitshoes_API_Testing`.
4. Chạy `cd tests && npm install` một lần.

**Khóa này truy cập được toàn bộ tài khoản Postman của bạn.** Không ghi vào code, không gửi cho ai, không đưa lên GitHub. Nó chỉ nằm trên máy bạn, repo không cần khóa.

## Mỗi lần thêm hoặc sửa test case

1. **Postman:** thêm request vào collection `Fitshoes_API_Testing`, đặt tên `TC_101 - Mô tả`, viết phần *Tests*, bấm Send để thử.
2. **Excel:** thêm dòng `TC_101` vào `tests/Testcase.xlsx` (cột A là mã TC) để kết quả được ghi đúng dòng.
3. **Đồng bộ và đẩy lên:** bấm đôi `tests/dong-bo-postman.bat`. Nó kéo collection từ Postman về repo, commit rồi push.
   Hoặc làm tay:
   ```
   cd tests
   npm run sync
   cd ..
   git add .
   git commit -m "Thêm TC_101"
   git push
   ```
4. Vào tab **Actions** trên GitHub xem kết quả sau 1–2 phút.

Pipeline chạy **mọi request có trong file collection**, không có danh sách test cố định trong file pipeline.

Nếu không dùng công cụ đồng bộ, bạn vẫn export collection ra JSON và ghi đè file trong `tests/postman/` như bình thường.

## Xem kết quả

Tab **Actions** → chọn lần chạy mới nhất:
- Dấu tích xanh: tất cả test đạt. Dấu X đỏ: có test lỗi.
- Mục **Artifacts → ket-qua-kiem-thu** có: `report.html` (báo cáo), `newman-result.json`, `Testcase_KetQua.xlsx` (Excel đã ghi kết quả), `server.log`.

## Chạy trên máy

```
cd server && npm install
# bật MongoDB, tạo server/.env, chạy: node server.js
node tests/ci/seed-accounts.js         # tạo admin@fitshoes.local / user@fitshoes.local
cd tests && npm install
npm test                               # chạy Newman, xuất tests/output/
npm run excel                          # ghi kết quả vào tests/output/Testcase_KetQua.xlsx
```

Lưu ý: server giới hạn 20 lần đăng nhập/đăng ký mỗi 15 phút. Chạy liên tục nhiều lần trên máy sẽ gặp lỗi 429, khởi động lại backend để xóa.

## Chatbot AI và test cần dịch vụ ngoài

- Test chatbot (TC_094) gọi Gemini thật. Nếu repo **không có** secret `GEMINI_API_KEY`, test này tự **bỏ qua** (skipped) và giữ kết quả cũ trong Excel.
- Muốn chạy thật: *Settings → Secrets and variables → Actions → New repository secret*, tên `GEMINI_API_KEY`. Không ghi khóa vào code.
- **TC_094 trong Postman cần có đoạn script này** (tab *Tests* của request TC_094). Thiếu nó thì GitHub (không có khóa Gemini) sẽ báo đỏ:
  ```js
  if (pm.variables.get('hasGemini') !== 'true') {
    pm.test.skip('Bỏ qua: không có GEMINI_API_KEY (chatbot gọi dịch vụ Gemini thật)');
  } else {
    pm.test('Status code là 200', () => pm.response.to.have.status(200));
    const j = pm.response.json();
    pm.test('Nội dung phản hồi đúng', () => { pm.expect(j.success).to.eql(true); pm.expect(j.reply).to.be.a('string').and.not.empty; });
  }
  ```
  Công cụ đồng bộ sẽ in cảnh báo nếu bản trong Postman chưa có đoạn này, vì lần đồng bộ sau sẽ ghi đè lên file trong repo.
- Test email (Gmail) và thanh toán ZaloPay thật (TC_060, 061, 066, 068) không nằm trong collection vì cần tài khoản dịch vụ thật. Trong Excel chúng vẫn ở trạng thái Blocked.

## Giới hạn

- Sửa trong Postman **không tự** đưa lên Git: phải chạy đồng bộ rồi push.
- Pipeline chỉ chạy các test đã viết trong collection, không tự sinh test case mới.
- File `Testcase.xlsx` trong repo **không** tự bị sửa sau mỗi lần chạy. Bản có kết quả được đính kèm ở Artifacts để tải về.
