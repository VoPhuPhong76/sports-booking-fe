# Kết quả kiểm tra base frontend

## Sidebar trên màn hình nhỏ — 04/12/2026

- Điều hướng người dùng chuyển thành sidebar qua nút menu ở chiều rộng tối đa 1100px; quản trị thu sidebar thành menu đóng/mở ở tối đa 960px. Header vẫn ghim và giữ chuông thông báo, tài khoản/đăng xuất nằm trong sidebar.
- Sidebar có nền phủ, khóa cuộn trang, giữ focus bàn phím, đóng bằng nút X/Escape/bấm nền/chọn trang. Mở lại đúng mục đang chọn, tự đóng và khôi phục cuộn khi chuyển về desktop; danh sách dài cuộn bên trong menu.
- Kiểm tra Chromium tại 320px, 390px, 820px, 960px, 1100px và chuyển về 1280px: 9 ca sidebar cùng 51 ca hồi quy base/admin/booking đạt. 149 unit/component tests, TypeScript, lint, production build và định dạng các file thay đổi đạt.
- Đã xem ảnh header/sidebar người dùng và quản trị; kiểm thử API dùng dữ liệu giả lập.

## Dropdown thông báo — 04/12/2026

- Chuông mở dropdown tại trang hiện tại; bỏ trang inbox riêng. Chỉ bấm một thông báo mới đánh dấu đã đọc và mở chi tiết booking/payment trong workspace tương ứng.
- Giữ số chưa đọc, SSE/polling, phân trang, đánh dấu từng mục/tất cả và thử lại khi API lỗi. Danh sách chỉ tải khi mở dropdown; đóng bằng Escape hoặc bấm ra ngoài, hủy điều hướng nếu phản hồi đánh dấu đã đọc đến sau khi đóng.
- 149 unit/component tests và 51 browser tests liên quan booking/base/admin đạt với API giả lập; lint, TypeScript, production build và định dạng các file thay đổi đạt.
- Đã xem ảnh dropdown tại 390px và 1280px, kiểm tra vùng cuộn và vị trí nằm trong viewport.

## Booking, payment và thông báo — 04/12/2026

- Bổ sung khôi phục hold sau mất phản hồi/reload, hoàn tất booking theo quyền và thời gian, đánh giá khách hàng và phản hồi chủ sân.
- ADMIN có đối soát, danh sách/chi tiết refund và toàn bộ các bước tạo/xử lý/hoàn tất/từ chối/hủy. Tạo/completion giữ nguyên key và body khi retry, kể cả sau reload; có kiểm tra ngân sách, version và upload chứng từ đúng scope qua R2/S3.
- Thông báo có inbox/count/read/read-all, link trong workspace và fetch SSE với Bearer header. Parser xử lý chunk/UTF-8/CRLF, reconnect/resync gộp tín hiệu, hủy stream/timer khi logout hoặc đổi phiên, REST polling dự phòng.
- Có thẻ nổi nhắc booking HELD/PENDING_PAYMENT sau khi rời trang: lấy dữ liệu backend qua reload, đếm ngược, thu gọn/mở lại, tiếp tục booking cũ và tự ẩn khi không còn hợp lệ. Đồng hồ cập nhật ngay khi quay lại tab; cache tách theo tài khoản.
- Lint, TypeScript, production build và kiểm tra định dạng các file thay đổi đạt. 149 unit/component tests và 171 browser tests toàn ứng dụng đạt, gồm 8 ca mới về popup nhắc booking.
- Đã xem ảnh màn hình hoàn tiền/thanh toán mobile; kiểm tra không tràn ngang ở 390px và 1280px.
- API, gateway và storage trong kiểm thử được giả lập; chưa thực hiện giao dịch thật hoặc deploy backend/frontend. Chi tiết: [booking/payment/thông báo](booking-payment-notifications.md).

## Tách workspace theo vai trò ADMIN — 30/11/2026

- ADMIN đăng nhập thường vào `/admin`, chỉ giữ return path thuộc workspace admin.
  Vai trò ADMIN được ưu tiên cả khi tài khoản đồng thời có CUSTOMER/PROVIDER.
  URL khách hàng tự chuyển sang dashboard hoặc route admin tương ứng; chờ xác
  định phiên trước khi dựng layout khách hàng để tránh nháy sai giao diện.
- Có `/admin/login`, `/admin/forgot-password`, `/admin/reset-password` riêng;
  dashboard, booking/payment list/detail, hồ sơ, bảo mật, 403/404 nằm trong admin.
  Bỏ link về trang sân, customer header/footer và hành động checkout/đặt lại trong
  portal. Logout/đổi mật khẩu/đổi quyền vai trò đang dùng quay về admin login.
- Link booking/payment qua lại và quay về danh sách giữ URL/filter trong admin.
  Legacy `/management/*`, `/bookings/:id`, `/payments/:id`, `/account*` còn tương
  thích cho ADMIN. PROVIDER/CUSTOMER tiếp tục dùng các luồng riêng trước đó.
- Giữ kiểm tra permission cho Identity và USER_READ_SELF cho hồ sơ; staff được
  ủy quyền không truy cập booking/payment ADMIN-only. Không sửa API/backend hoặc
  tự cấp thêm quyền cho tài khoản.
- Unit: 111/111 đạt, gồm 19 ca mới cho ưu tiên vai trò và giới hạn return path.
  TypeScript, production build, lint và format các file sửa đạt.
- E2E: 46 ca Identity/management và 5 ca admin mới đạt. Lần toàn bộ 139 ca có
  138 ca đạt; một checkout không tải được CSS do Chromium ERR_NO_BUFFER_SPACE.
  Chạy riêng toàn bộ `e2e/checkout.spec.ts` với 1 worker: 19/19 đạt, gồm ca đó.
- Đã xem ảnh login/dashboard/admin booking desktop 1280px và mobile 390px;
  kiểm tra booking, payment, security không tràn ngang và không có customer chrome.
  Các ca admin dùng API mock, chưa đăng nhập tài khoản admin trên BE thật.

## Trải nghiệm cập nhật bộ lọc và lịch sân — 30/11/2026

- Bỏ key theo query string trên form sân, booking, thanh toán và danh mục quyền.
  Input/select dùng draft state, đồng bộ theo giá trị bộ lọc khi Back/Forward;
  đổi trang hoặc param không liên quan giữ nguyên bản nháp và DOM input.
- Các danh sách giữ dữ liệu trước trong lúc cập nhật, có thông báo cục bộ và
  aria-busy. Phân trang hiển thị số trang của dữ liệu đang xem, khóa thao tác
  phân trang khi dữ liệu trước chỉ là placeholder. Dữ liệu riêng tư chỉ được
  giữ trong cùng phạm vi tài khoản, không bật placeholder mặc định toàn app.
- Chỉ đổi pathname/hash mới chuyển focus sang nội dung trang; đổi query không
  lấy focus khỏi ô nhập hoặc nút chọn giờ. Các bộ lọc/phân trang giữ vị trí cuộn.
- Thêm skeleton theo dạng thẻ sân, booking/payment, bảng và khung giờ. Vùng kết quả
  ghi nhớ chiều cao trước khi tải, giữ chỗ trong lúc pending/refetch và hỗ trợ
  prefers-reduced-motion. Đổi ngày thay lưới giờ bằng skeleton, không cho dùng giờ
  của ngày trước trong lúc tải lịch mới.
- Chromium desktop 1280px và mobile 390px dùng API thật: lọc "Gò" từ 3 sân còn
  1 sân, giữ focus, hiện trạng thái cập nhật và không tràn ngang. Đã xem ảnh
  skeleton và kết quả đang cập nhật ở hai kích thước.
- Unit/component: 92/92 đạt; TypeScript, production build, lint và Prettier các
  file sửa đạt. Playwright Chromium: 134/134 E2E đạt trong lần chạy toàn bộ cuối.
  E2E kiểm tra giữ DOM/focus/kết quả khi API chậm, draft qua phân
  trang, Back/Forward, giữ chiều cao lịch và chặn giờ cũ trong lúc tải ngày mới.
- E2E danh mục quyền được đổi sang chờ request và trạng thái cập nhật hoàn tất,
  vì ô ROLE_READ cũ vẫn có thể hiển thị ngay sau khi bấm lọc.

## Giữ vị trí cuộn khi chọn lịch sân — 30/11/2026

- Tái hiện bằng Chromium: chọn khung giờ làm scrollY từ 491px (desktop) và 1043px
  (mobile) về 0 vì đổi query params kích hoạt ScrollRestoration.
- Thêm `preventScrollReset: true` khi đổi ngày, chọn/bỏ giờ và xóa lựa chọn sau
  xung đột. Giữ nguyên cơ chế cuộn khi điều hướng sang trang khác.
- Hai ca E2E mới kiểm tra chọn/bỏ giờ, đổi ngày, Back và về danh sách ở 1280px/390px;
  cả 19 ca trong `e2e/booking.spec.ts` đạt sau sửa.
- Unit/component: 92/92 đạt. Lint, TypeScript và Prettier các file sửa đạt.

## Kiểm tra 403 với API đang triển khai — 30/11/2026

- Dùng API thực theo `.env`: `https://56.10.184.33/api/v1`.
- GET `/sports` không có Origin trả 200. GET có Origin `http://127.0.0.1:5173`
  và OPTIONS `/auth/login` từ origin này đều trả `403 Invalid CORS request`.
- Cùng hai request từ `http://localhost:5173` trả 200 và có
  `Access-Control-Allow-Origin: http://localhost:5173`. Nguyên nhân 403 local là
  origin không khớp allowlist của backend đang triển khai.
- Đổi hostname dev mặc định trong `vite.config.ts` sang `localhost`, cập nhật
  README và hướng dẫn setup. Không đổi API base hoặc cấu hình auth.
- Chromium mở `http://localhost:5173/` và `/courts` với API thật: document/API trả
  200, nhận 2 môn và hiển thị 3 sân; không có lỗi JavaScript/console.
- Unit/component: 92/92 đạt. Lint, TypeScript/production build và Prettier trên
  các file chỉnh sửa đạt.
- Playwright Chromium: 127/127 E2E đạt với API mock, gồm đăng nhập/khôi phục phiên,
  phân quyền, đặt sân, checkout, lịch sử thanh toán và upload.
- Origin production `https://sanviet.vn` cũng bị API IP hiện tại từ chối CORS;
  `https://api.sanviet.vn` báo chứng chỉ TLS hết hạn khi kiểm tra bằng curl.
  Chưa thay cấu hình hoặc restart backend/hạ tầng đang triển khai.
- Chưa kiểm tra đăng nhập với tài khoản thật hoặc giao dịch thanh toán thật.

## Khác subdomain và CORS — 29/11/2026

- FE gọi trực tiếp `https://api.sanviet.vn/api/v1`; đã bỏ Vite API proxy và biến API_PROXY_TARGET. API base phải là URL HTTP/HTTPS đầy đủ.
- `npm run test`: 92 test đạt; `npm run lint` và `npm run build`: đạt. Bundle production chứa đúng API URL mới.
- Playwright Chromium: 35 ca base/identity đạt với request API khác origin FE. Các ca vẫn mock API, không xác nhận hạ tầng domain thật.
- Backend `SecurityCorsTest`: đạt 14 ca, gồm origin `https://sanviet.vn`, localhost dev, JSON/Bearer preflight, Idempotency-Key, phản hồi 401 có CORS và từ chối origin ngoài allowlist.
- Backend `.env` local có origin production và localhost dev/preview. `.env.example` dành cho localhost; `sports-booking-be/deploy/frontend.env.example` chỉ cho phép `https://sanviet.vn` trong production. CORS giữ credentials=false, FE giữ credentials=omit.
- Format các file thay đổi đạt; lỗi format có sẵn ở các file ngoài phạm vi vẫn còn như ghi nhận bên dưới.
- Chưa thay DNS/TLS, chưa áp dụng env hoặc restart backend trên server. Cần merge mẫu env production vào env file mà deployment BE đang dùng, recreate/restart BE và deploy dist FE. Hướng dẫn và lệnh kiểm tra preflight nằm trong `docs/setup.md`.

## Cập nhật auth — 29/11/2026

- `npm run lint`: đạt.
- `npm run build`: đạt TypeScript và production build.
- `npm run test`: 92 test trong 12 file đạt.
- Playwright Chromium: 35 ca trong `e2e/base.spec.ts` và `e2e/identity.spec.ts` đã đạt; lần đầu 33 đạt, 2 lỗi selector trùng header/footer đã sửa và chạy lại đạt.
- Prettier trên các file thay đổi: đạt. `npm run check` toàn repo dừng ở format:check vì 123 file không thay đổi còn lỗi format từ trước; không format lại ngoài phạm vi auth.
- Đã kiểm tra login/refresh JSON, Bearer trên API bảo vệ, không cookie credentials hoặc custom transport header; refresh đồng thời giữa tab; không replay sau 5xx, mất phản hồi, timeout, response sai hay reload; migration marker cũ; logout khi access token hết hạn.
- Không sửa backend. Unit/browser tests dùng API mock theo contract source backend hiện tại, chưa xác nhận phiên bản deploy thật hoặc giao dịch SePay thật.

## Lần thiết lập trước

Kiểm tra local trong phiên thiết lập ngày 15/10/2026, Node.js 24.14.1 / npm 11.11.0.

- npm run check: đạt formatting, lint không warning, TypeScript strict, unit/component tests và production build.
- 12 unit/component tests đạt: API client, refresh đồng thời, phiên cũ sau logout, auth/role guard và helpers.
- 6 kịch bản Playwright Chromium đạt: tìm/xem sân, đăng nhập và khôi phục phiên, provider,
  mobile/404, thử lại khi API lỗi, đồng bộ form khi Back trên trình duyệt.
- Đã xem ảnh giao diện desktop/mobile; trang chủ không tràn ngang ở kích thước kiểm tra.
- npm audit khi cài dependency báo 0 lỗ hổng.

## Phạm vi

Browser tests dùng API mock theo contract backend, không xác nhận tích hợp server thật.
Lần kiểm tra proxy local nhận HTTP 502 và backend cổng 8080 không phản hồi; cần khởi động
backend rồi kiểm tra đăng nhập, danh sách sân, chi tiết và ảnh với dữ liệu thật.

GitHub Actions có cấu hình chạy lại các kiểm tra khi mở PR vào main. Kết quả local ở trên
không thay thế trạng thái workflow trên GitHub.
