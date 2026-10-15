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

session.ts giữ access token memory, refresh sessionStorage và snapshot cho React.
client.ts xử lý refresh theo một promise dùng chung và một lần retry.
Revision guard ngăn response refresh cũ khôi phục phiên đã logout/đổi tài khoản.
Auth request không tự retry refresh, tránh vòng lặp login/refresh.
Không tự gán role PROVIDER trong UI. Role đến từ backend.

Không dùng dangerouslySetInnerHTML để render mô tả/nội quy sân.
Ảnh chỉ nhận URL HTTP/HTTPS. Route guard không thay thế phân quyền server.

## Giao diện

CSS tokens ở đầu global.css; component giữ class dễ tìm.
Màu green/paper/lime dùng thống nhất; trạng thái focus, loading, empty, error có sẵn.
Giữ label cho input, alt cho ảnh, aria cho icon-only action.
Cần kiểm tra cả 390px và desktop trước khi mở PR.

## Phạm vi base

Có trang minh họa tích hợp thật, không có nghiệp vụ đặt sân/thanh toán hoàn chỉnh.
Không đưa thuật toán tính tiền/kiểm tra trùng booking vào frontend làm nguồn quyết định.
Backend trả giá và kiểm tra quyền ở thời điểm xác nhận.
