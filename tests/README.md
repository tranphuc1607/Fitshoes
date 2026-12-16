# Kiểm thử API FitShoes từ file Excel

`Testcase.xlsx` là nguồn duy nhất. Công cụ đọc sheet **API_Test**, sinh collection Postman, chạy bằng Newman
rồi ghi PASS/FAIL ngược vào sheet "Danh sách Test Case" (cột Kết quả thực tế, Trạng thái, Ngày thực hiện, Ghi chú).

## Chạy
1. Bật MongoDB và backend: `cd server && node server.js` (cổng 8081).
2. **Đóng file Excel**, rồi bấm đôi `chay-test.bat` (hoặc `npm test`). Công cụ chạy trên `Testcase.xlsx` trong thư mục này.
3. Mở `Testcase.xlsx` xem kết quả. FAIL có lý do ở cột Ghi chú (bắt đầu bằng `[Auto]`).

`theo-doi-excel.bat` (hoặc `npm run watch`): tự chạy lại mỗi khi bạn lưu Excel.
Lần đầu cần `npm install`; `.bat` tự làm. 

## Thêm test case mới
Thêm một dòng vào sheet **API_Test** (mã TC nên trùng một dòng ở sheet test case để ghi kết quả). Cách dễ nhất: copy một dòng có sẵn rồi sửa.
Sheet API_Test được điền sẵn 58 dòng; tạo lại từ đầu: `npm run init-sheets -- --force` (mất các sửa tay).

Cột của `API_Test` (khi cần sửa tay):

| Cột | Ý nghĩa |
|---|---|
| Mã TC / Bật (Y/N) / Tên | `N` = bỏ qua dòng này |
| Method, Đường dẫn | đường dẫn nằm sau `baseUrl`, ví dụ `/products/{{productId}}` |
| Đăng nhập | `none`, `user`, `user2`, `admin` (owner), `granted` (user được cấp quyền admin), `invalid` (token sai) |
| Body | JSON, hoặc upload: `form: avatar=@fixtures/avatar.png` |
| HTTP mong đợi | `200` hoặc `200\|201` |
| Điều kiện kiểm tra | mỗi dòng một điều kiện (xem dưới) |
| Lưu biến | `tên = đường.dẫn`, dùng ở các dòng sau bằng `{{tên}}` |

Điều kiện: `success == true`, `message contains abc`, `token is string` (string/number/boolean/array/object/lowercase),
`total exists`, `passwordHash not exists`, `revenue.total > 0`, `x != y`, `x not contains y`. Có thể dùng `{{biến}}`.

Biến có sẵn: `{{userId}} {{user2Id}} {{adminId}} {{deleteUserId}} {{userEmail}} {{userPassword}} {{productId}}
{{productUpdateId}} {{productDeleteId}} {{orderId}} {{$timestamp}}`. Mỗi lần chạy, công cụ tạo lại các dữ liệu mẫu
này trong MongoDB (user `fx_*@fitshoes.local`, sản phẩm `FX_*`), nên không bị giới hạn 20 lần đăng nhập/15 phút.

## Lưu ý
- **Lỗi 429 "Quá nhiều yêu cầu"**: backend chỉ cho 20 lần đăng ký/đăng nhập mỗi 15 phút, mỗi lần chạy dùng khoảng 12 lần.
  Chạy liên tiếp từ lần thứ 2 sẽ có các ca TC_011–TC_015 FAIL vì 429. Khởi động lại backend (`node server.js`) rồi chạy lại.
- Backend và công cụ phải dùng chung `JWT_SECRET` (tự đọc từ `server/.env`).
- Nếu Excel đang mở thì không ghi được kết quả; xem `output/ket-qua.json`. `output/collection.postman.json` import được vào Postman.
- Ca cần ZaloPay/Gmail thật, chatbot AI, giao diện và TC_076 (chuyển quyền owner) không nằm trong API_Test.
- Trạng thái sau lần chạy sẽ làm sheet "Tổng hợp" tính lại khi mở file bằng Excel.
