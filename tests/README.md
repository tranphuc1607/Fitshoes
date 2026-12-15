# Kiểm thử API FitShoes tự động (Postman + Newman + GitHub Actions)

## Cách hoạt động

```
Sửa/thêm test trong Postman  →  commit + push  →  GitHub Actions tự chạy
   →  khởi động MongoDB + backend  →  chạy toàn bộ collection bằng Newman
   →  báo xanh/đỏ  →  ghi kết quả vào Testcase.xlsx  →  đính kèm báo cáo
```

Pipeline nằm ở `.github/workflows/api-test.yml`. Nó chạy khi: push, pull request, mỗi đêm 02:00 (giờ VN) và khi bấm **Run workflow** thủ công.

## Cách A (khuyên dùng): chỉ sửa trong Postman, không export, không commit JSON

Pipeline tự kéo collection mới nhất từ tài khoản Postman (bước "Lấy collection mới nhất từ Postman").

**Thiết lập một lần**
1. Postman → ảnh đại diện → *Settings* → *Account Settings* → *API keys* → *Generate API Key*. Sao chép khóa (bắt đầu bằng `PMAK-`).
2. GitHub → repo → *Settings* → *Secrets and variables* → *Actions* → *New repository secret*. Tên `POSTMAN_API_KEY`, dán khóa. **Không gửi khóa cho ai, không ghi vào code.**
3. Trong Postman, collection phải tên đúng `Fitshoes_API_Testing`.

**Mỗi lần thêm test case**
1. Trong Postman, thêm request vào collection, đặt tên `TC_101 - Mô tả`, viết phần *Tests*, bấm Send để thử.
2. Thêm dòng `TC_101` vào `tests/Testcase.xlsx` (nếu muốn Excel ghi được kết quả), rồi commit và push.
3. Nếu chỉ sửa trong Postman và không có gì để commit: vào tab **Actions** → *API Test* → **Run workflow**. Pipeline cũng tự chạy mỗi đêm.

Lưu ý: sửa trong Postman **không tự kích hoạt** pipeline. Pipeline chạy khi push, theo lịch đêm, hoặc khi bấm Run workflow. Khi chạy, nó luôn lấy bản collection mới nhất từ Postman.

Nếu bước kéo collection báo lỗi (sai khóa, sai tên collection) thì pipeline dừng và báo đỏ, không chạy nhầm bản cũ.

## Cách B (không dùng khóa Postman): export file JSON

Nếu repo **không có** secret `POSTMAN_API_KEY`, pipeline dùng file JSON trong repo:

## Thêm hoặc sửa test case (Cách B)

1. Mở Postman, import `tests/postman/Fitshoes_API_Testing.postman_collection.json` và môi trường `Fitshoes_Local.postman_environment.json`.
2. Thêm request mới. **Đặt tên theo dạng `TC_101 - Mô tả ngắn`** (mã TC ở đầu tên). Viết phần *Tests* bằng `pm.test(...)`.
3. Thử trên máy (Send hoặc Run collection), rồi **Export** collection, ghi đè file JSON trong thư mục `tests/postman/`.
4. Thêm dòng `TC_101` vào `tests/Testcase.xlsx` (cột A là mã TC) để kết quả được ghi đúng dòng.
5. `git add . && git commit -m "Thêm TC_101" && git push`. Pipeline tự chạy toàn bộ test, cả test cũ lẫn test mới.

Pipeline chạy **mọi request có trong collection**, không có danh sách test cố định trong file pipeline.

## Xem kết quả

Vào tab **Actions** trên GitHub, chọn lần chạy mới nhất:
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
- Muốn chạy thật: vào *Settings → Secrets and variables → Actions → New repository secret*, tên `GEMINI_API_KEY`, dán khóa của bạn. Không ghi khóa vào code.
- Test email (Gmail) và thanh toán ZaloPay thật (TC_060, 061, 066, 068) không nằm trong collection vì cần tài khoản dịch vụ thật. Trong Excel chúng vẫn ở trạng thái Blocked.

## Giới hạn

- Pipeline chỉ chạy các test đã viết trong collection. Nó không tự sinh test case mới.
- File `Testcase.xlsx` trong repo **không** tự bị sửa sau mỗi lần chạy. Bản có kết quả được đính kèm ở Artifacts để tải về.
