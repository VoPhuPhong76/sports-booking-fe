# Quy ước base frontend

## Phân lớp

app cấu hình provider/router; pages là trang tổng quát.
features chứa từng nghiệp vụ: API, types/schemas, queries, components và pages.
shared chỉ chứa phần tái sử dụng, không import ngược nghiệp vụ.

Mỗi feature mới có thể bắt đầu:

```text
features/<feature>/
  api.ts
  types.ts
  queries.ts
  components/
  pages/
```

Không tạo service/repository frontend mô phỏng JPA. Kiểu dữ liệu frontend bám contract REST.
Không thêm state library khi Context/useSyncExternalStore/Query đã đủ.

## Dữ liệu

TanStack Query giữ state từ server; React/useState giữ form và UI local.
Query key phải gồm userId nếu dữ liệu thuộc user, và filters/page nếu có phân trang.
Logout hủy query, xóa cache; tránh dùng cache của tài khoản cũ cho tài khoản mới.
Không retry mutation tự động để tránh tạo dữ liệu lặp.

Validation bằng Zod, React Hook Form. Dữ liệu auth được kiểm tra trước khi cập nhật phiên.
TypeScript strict giúp kiểm tra tĩnh, không thay runtime validation cho mọi endpoint.

## Auth

Access token ở memory; refresh token browser ở cookie HttpOnly. Storage chia sẻ metadata, vẫn đọc legacy để migration.
HTTP client đồng bộ và kiểm tra user/session identity trước gửi và retry; async callback kiểm tra lại ownership. Upload giữ identity của task.
Web Locks chung cho login/refresh/logout. Refresh có Idempotency-Key, BE phục hồi kết quả mã hóa trong 120 giây, FE giới hạn 110 giây. Request/chờ khóa có deadline.
Revision guard chặn response cũ; storage write failure không nhập lại snapshot cũ. Restore lỗi có nguyên nhân và nút đăng nhập lại.
Không tự gán role PROVIDER trong UI. Role đến từ backend.

Không dùng dangerouslySetInnerHTML để render mô tả/nội quy sân.
Ảnh chỉ nhận URL HTTP/HTTPS. Route guard không thay thế phân quyền server.

## Giao diện

CSS tokens ở đầu global.css; component giữ class dễ tìm.
Màu green/paper/lime dùng thống nhất; trạng thái focus, loading, empty, error có sẵn.
Giữ label cho input, alt cho ảnh, aria cho icon-only action.
Cần kiểm tra cả 390px và desktop trước khi mở PR.

## Phạm vi base

Có danh sách/chi tiết sân, đặt/hủy booking, checkout SePay, kết quả và quản lý thanh toán.
Không đưa thuật toán tính tiền/kiểm tra trùng booking vào frontend làm nguồn quyết định.
Backend trả giá và kiểm tra quyền ở thời điểm xác nhận.

## Request, cache và navigation

Booking/payment/court/upload kiểm tra schema runtime ở biên API. Query giao dịch có staleTime=0, refetch khi focus; checkout yêu cầu đọc mới thành công trước submit form.
Hold journal lưu theo fingerprint/user/court trong localStorage, khóa đọc/tạo giữa tab, tối đa 100 operation mỗi user. Kết quả terminal được loại bỏ khi kiểm tra; không ghi đè operation chưa rõ bằng lựa chọn khác.
Router thông báo navigation intent qua abstraction dùng chung; feature không import app/router. Login/hold/checkout chỉ redirect nếu intent còn hiện hành. Layout thống nhất title/focus/ScrollRestoration; CSS chỉ dùng font weight có asset.
