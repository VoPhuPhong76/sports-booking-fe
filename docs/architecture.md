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

FE và BE khác subdomain: `https://sanviet.vn` gọi trực tiếp `https://api.sanviet.vn/api/v1`. Dev/preview cũng gọi API bằng URL đầy đủ, không qua Vite proxy. Backend quản lý CORS allowlist theo origin FE; ảnh API tương đối được resolve theo origin BE.

Login/refresh nhận cặp access token và refresh token qua JSON theo backend hiện tại. Cặp token, user, sessionId và hạn access token được lưu ở localStorage để khôi phục và đồng bộ tab; vẫn đọc sessionStorage legacy khi chưa có shared session. Không dùng cookie transport; dữ liệu placeholder của protocol cookie cũ bị từ chối và cần đăng nhập lại.
HTTP client đồng bộ và kiểm tra user/session identity trước gửi và retry; async callback kiểm tra lại ownership. Upload giữ identity của task.
Web Locks đồng bộ login/refresh giữa các tab. Refresh POST JSON `{ refreshToken }`, không kèm Authorization, X-Auth-Transport hay Idempotency-Key; mọi API request dùng credentials=omit. Request/chờ khóa có deadline.
Refresh token chỉ dùng một lần; backend không hỗ trợ recovery/idempotency cho refresh. FE lưu marker theo SHA-256 của token trước dispatch. Mọi lỗi sau dispatch (mất mạng, timeout, 5xx, response sai) xóa phiên và yêu cầu đăng nhập lại; không thử lại token cũ. Marker chỉ được bỏ sau khi cặp token mới lưu thành công, ngăn replay khi tab đóng hoặc storage còn snapshot cũ. Marker của refresh operation từ phiên bản FE trước cũng được kiểm tra khi migration.
Revision guard chặn response cũ; storage write failure không nhập lại snapshot cũ. Lỗi trước dispatch do storage/Web Locks cho phép thử khôi phục lại. Logout dùng Bearer và cho phép refresh access token hết hạn trước khi thu hồi phiên; luôn xóa phiên local khi hoàn tất, nhưng không xóa login mới xuất hiện trong lúc chờ.
Không tự gán role PROVIDER trong UI. Role đến từ backend.

Không dùng dangerouslySetInnerHTML để render mô tả/nội quy sân.
Ảnh chỉ nhận URL HTTP/HTTPS. Route guard không thay thế phân quyền server.

## Giao diện

CSS tokens ở đầu global.css; component giữ class dễ tìm.
Màu green/paper/lime dùng thống nhất; trạng thái focus, loading, empty, error có sẵn.
Giữ label cho input, alt cho ảnh, aria cho icon-only action.
Loading ban đầu dùng chung `PageLoadingProvider` để giữ nguyên một spinner từ tải route,
khôi phục phiên đến khi dữ liệu cần thiết sẵn sàng. Trang có query gọi
`usePageLoading(query.isLoading)`; `ResultsRegion` ở cấp trang truyền `fullPage`.
Gộp các query song song cần cho trang vào cùng điều kiện; query phụ thuộc có thể đăng ký
trong component con khi mount. Không dùng `isPending` của query đang bị disabled để chặn trang.
Sau lần tải đầu, lọc, phân trang, đổi tab, tải ảnh và mở form dùng `SectionLoadingState`,
`SkeletonGroup` hoặc trạng thái cập nhật của `ResultsRegion`; không bật lại loading toàn trang.
Query chỉ phát sinh sau thao tác người dùng không đăng ký loading toàn trang.
Thêm trường hợp vào `e2e/loading-screens.spec.ts` khi bổ sung màn hình tải dữ liệu mới.
Cần kiểm tra cả 390px và desktop trước khi mở PR.

## Phạm vi base

Có danh sách/chi tiết sân, đặt/hủy booking, checkout SePay, kết quả và quản lý thanh toán.
Không đưa thuật toán tính tiền/kiểm tra trùng booking vào frontend làm nguồn quyết định.
Backend trả giá và kiểm tra quyền ở thời điểm xác nhận.

## Request, cache và navigation

Booking/payment/court/upload kiểm tra schema runtime ở biên API. Query giao dịch có staleTime=0, refetch khi focus; checkout yêu cầu đọc mới thành công trước submit form.
Hold journal lưu theo fingerprint/user/court trong localStorage, khóa đọc/tạo giữa tab, tối đa 100 operation mỗi user. Kết quả terminal được loại bỏ khi kiểm tra; không ghi đè operation chưa rõ bằng lựa chọn khác.
Router thông báo navigation intent qua abstraction dùng chung; feature không import app/router. Login/hold/checkout chỉ redirect nếu intent còn hiện hành. Layout thống nhất title/focus/ScrollRestoration; CSS chỉ dùng font weight có asset.
