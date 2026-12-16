# Kiểm thử API FitShoes tự động (Postman Native Git + Newman + GitHub Actions)

Collection nằm trong Git dưới dạng file YAML, do Postman tự ghi (tính năng **Native Git / Local View**).
Không cần export, không cần công cụ đồng bộ, không cần Postman API key.

## Luồng làm việc

```
Viết test trong Postman (Local View)  →  Postman tự ghi vào tests/postman/*.yaml
   →  git commit + push
   →  GitHub Actions: bật MongoDB + backend
   →  ci/build-collection.js ghép các file YAML thành 1 collection JSON
   →  Newman chạy collection  →  báo xanh/đỏ + báo cáo HTML
```

Pipeline (`.github/workflows/api-test.yml`) chạy khi: push, pull request, mỗi đêm 02:00 (giờ VN) và khi bấm **Run workflow**.

## Thiết lập một lần trên máy tester

1. `git clone https://github.com/tranphuc1607/Fitshoes.git`
2. Mở Postman Desktop (v12 trở lên) → **Open Folder** (thanh dưới cùng) → chọn thư mục `Fitshoes` vừa clone.
3. Collection `Fitshoes_API_Testing` hiện trong Local View.

## Mỗi lần thêm hoặc sửa test case

1. `git pull`, tạo nhánh mới nếu làm theo pull request.
2. Trong Postman: thêm request vào đúng thư mục, đặt tên `TC_101 - Mô tả`, viết test ở tab *Scripts*, bấm Send để thử, **Save** (Ctrl+S).
3. Commit và push (bằng Git trong Postman, VS Code hoặc dòng lệnh).
4. Vào tab **Actions** trên GitHub xem kết quả.

Request chạy theo thứ tự thư mục và thứ tự sắp xếp trong Postman.

## Xem kết quả

Tab **Actions** → chọn lần chạy mới nhất:
- Dấu tích xanh: tất cả test đạt. Dấu X đỏ: có test lỗi.
- Mục **Artifacts → ket-qua-kiem-thu** có `report.html`, `newman-result.json`, `server.log`.

Kết quả không được ghi vào Excel. `Testcase.xlsx` chỉ là tài liệu test case.

## Chạy trên máy

```
cd server && npm install
# bật MongoDB, tạo server/.env, chạy: node server.js
node tests/ci/seed-accounts.js         # tạo admin@fitshoes.local / user@fitshoes.local
cd tests && npm install
npm test                               # ghép YAML + chạy Newman, xuất tests/output/
```

Server giới hạn 20 lần đăng nhập/đăng ký mỗi 15 phút. Chạy nhiều lần liên tiếp sẽ gặp lỗi 429, khởi động lại backend để xóa.

## Lưu ý khi viết test

- **Biến dùng trên GitHub phải là biến của collection** (tab *Variables* của `Fitshoes_API_Testing`). CI không đọc file `Fitshoes_Local.environment.yaml`.
- `ci/build-collection.js` hiện hỗ trợ: header, query, body JSON hoặc text, auth Bearer, script trước và sau request. Nếu dùng kiểu khác (form-data, Basic auth...) thì cần bổ sung vào script này. Auth hoặc script đặt ở cấp collection/thư mục cũng chưa được ghép.
- Postman CLI 1.16.0 chưa chạy được thư mục YAML này (lỗi `EISDIR`), nên mới cần bước ghép + Newman.
- Không ghi mật khẩu thật hay API key vào collection: mọi thứ trong đó đều lên GitHub.

## Chatbot AI và test cần dịch vụ ngoài

- TC_094 gọi Gemini thật. Nếu repo không có secret `GEMINI_API_KEY`, test này tự bỏ qua (script của TC_094 kiểm tra biến `hasGemini`). Chạy trên máy muốn test thật: `npm test -- --env-var "hasGemini=true"`.
- Bật trên GitHub: *Settings → Secrets and variables → Actions → New repository secret*, tên `GEMINI_API_KEY`.
- Test email (Gmail) và thanh toán ZaloPay thật (TC_060, 061, 066, 068) không nằm trong collection vì cần tài khoản dịch vụ thật.
