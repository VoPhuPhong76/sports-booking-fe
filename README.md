# Sân Việt · Sports Booking Frontend

Frontend ReactJS cho đồ án quản lý đặt sân thể thao, gồm Identity, quản trị tài khoản và nền tảng tìm sân, quản lý ảnh.
Frontend độc lập, kết nối REST API Spring Boot của repository `sports-booking-be`.

## Identity và quản trị

Đã tích hợp đầy đủ 26 endpoint Identity, gồm đăng ký/xác minh email, khôi phục và đổi mật khẩu qua OTP, quản lý phiên, cập nhật hồ sơ, quản trị người dùng, vai trò và quyền. Xem [tài liệu Identity](docs/identity-integration.md) để đối chiếu endpoint, quyền truy cập và cấu hình email.

Khu vực quản trị nằm tại `/admin`, đăng nhập riêng tại `/admin/login`. Tài khoản có vai trò ADMIN luôn làm việc trong layout quản trị, kể cả khi đồng thời có CUSTOMER/PROVIDER; đăng nhập thường vào dashboard, link sâu dưới `/admin` được giữ lại. Booking, thanh toán, hồ sơ và bảo mật đều có route admin riêng; đăng xuất quay về trang đăng nhập quản trị. Nhân viên được ủy quyền vẫn chỉ thấy chức năng theo permission. Backend cần bản mới có migration V18 và trường `version`. Đặt `APP_FRONTEND_BASE_URL` của backend đúng địa chỉ frontend để liên kết kích hoạt email hoạt động.

## Chạy nhanh

Yêu cầu **Node.js 24.14.1** (xem `.nvmrc`) và npm 11.

```bash
cd /g/sports-booking-fe
npm ci
cp .env.example .env.local
npm run dev
```

PowerShell: dùng `Set-Location G:\sports-booking-fe`, `npm.cmd` nếu policy chặn npm.ps1,
và `Copy-Item .env.example .env.local`.

Mở **http://localhost:5173**. Backend local chạy ở cổng **8080**.
Giữ terminal dev server mở. Code đổi sẽ tự cập nhật, không cần restart liên tục.
`localhost` và `127.0.0.1` là hai origin khác nhau với CORS. API từ xa hiện cho phép
`http://localhost:5173`; mở bằng `http://127.0.0.1:5173` có thể bị `403 Invalid CORS request`.

`.env.local` đã được tạo trên máy ban đầu. Người clone repo cần tự copy từ example.

## Stack và lựa chọn

- React 19 + TypeScript strict + Vite: SPA phù hợp backend Spring Boot riêng.
- React Router: routing theo module, lazy load trang, 403/404 và bảo vệ route theo role/permission.
- TanStack Query: tải dữ liệu, loading/error, cache, cancellation.
- Fetch API dùng chung: ApiResponse/PageResponse/ErrorResponse đúng contract backend.
- React Hook Form + Zod: validate form và response đăng nhập.
- CSS thuần với biến màu/khoảng cách, responsive; Lucide cho icon.
- Oxlint (đi kèm template Vite hiện tại) + Prettier + EditorConfig.
- Vitest + Testing Library cho logic/API/auth; Playwright cho luồng trình duyệt.
- npm, package-lock.json và phiên bản toolchain được lưu để cả nhóm cài nhất quán.

Không có một cấu trúc React duy nhất bắt buộc cho mọi dự án. Các lựa chọn này phục vụ
một frontend SPA làm việc cùng backend REST hiện có. Nếu có nhu cầu SEO/SSR lớn, nhóm
có thể xem xét framework khi yêu cầu đó xuất hiện.

## Base đã có

- Widget trợ lý AI: chat SSE, lịch sử hội thoại, khôi phục run và xác nhận đề xuất đặt/hủy/thanh toán. Xem [tích hợp AI](docs/ai-chat.md).
- Trang chủ responsive; giao diện khi backend lỗi/đang tải/chưa có dữ liệu.
- Danh sách sân với keyword/city/sportId, query params trên URL, phân trang.
- Chi tiết sân, ảnh, tiện ích, nội quy.
- Chọn ngày/slot, tạm tính và tạo giữ chỗ; giữ lựa chọn khi đăng nhập và dùng lại key khi retry.
- Lịch đặt của tôi: lọc trạng thái/ngày, phân trang; chi tiết booking, đếm ngược hold, đọc trạng thái thanh toán/hoàn tiền.
- Checkout SePay: chọn phương thức, tạo/tiếp tục checkout và submit form ký sẵn; giữ key khi retry/reload.
- Hủy booking: xác nhận, nhập lý do, gửi version hiện tại; xử lý xung đột và làm mới booking/payment.
- Lịch sử/chi tiết thanh toán: lọc trạng thái, booking và ngày; xem attempts, transactions, refund summary.
- Quản lý booking/payment cho PROVIDER/ADMIN: bộ lọc theo URL, phân trang và mở chi tiết theo scope BE.
- Trang kết quả SePay: đọc payment/booking, polling mỗi 3 giây tối đa 60 giây, dừng theo trạng thái và kiểm tra lại thủ công.
- Đăng nhập, đăng xuất, tải thông tin tài khoản.
- Khôi phục phiên khi reload, refresh token khi gặp 401, chỉ refresh một lần cho request đồng thời.
- Trang chủ sân mẫu liệt kê sân thuộc tài khoản; role PROVIDER.
- Shared uploader: direct PUT R2/S3, progress/cancel/retry; quản lý ảnh sân và chứng từ hoàn tiền theo quyền.
- Booking/payment: availability, khôi phục hold, checkout SePay, hủy/hoàn tất booking, đối soát và toàn bộ API refund ADMIN.
- Thông báo: inbox, số chưa đọc, đánh dấu đọc và cập nhật SSE; đánh giá của khách sau khi hoàn tất booking và phản hồi của chủ sân.
- Shared button, field, loading/error/empty state, layout, biến môi trường, alias `@/`.
- CI kiểm tra formatting, lint, typecheck, test, build và browser tests.
- PR template và hướng dẫn chia nhánh.

Đây là base để phát triển tiếp, chưa phải frontend hoàn chỉnh của toàn bộ SRS.
Chưa có bộ tìm kiếm nâng cao đầy đủ hoặc chỉnh sửa thông tin/lịch/giá sân.
Xem [booking, payment và thông báo](docs/booking-payment-notifications.md), [lịch sử và quản lý](docs/payment-management.md), [hủy/tiếp tục thanh toán](docs/booking-actions.md), [kết quả/polling](docs/payment-result.md), [checkout SePay](docs/checkout-sepay.md),
[luồng booking đã tích hợp](docs/booking-flow.md), [lớp dữ liệu](docs/booking-payment-data.md)
và [contract BE](docs/booking-payment-contract.md).

## Cấu trúc

```text
src/
  app/                 providers, query client, router, route error
  features/
    auth/              schema, API, login/account, protected route
    bookings/          types, API, hooks, danh sách/chi tiết, giữ key thao tác
    courts/            types, API, queries, cards, listing/detail
    payments/          types, API, cache keys, query/mutation hooks
    provider/          trang danh sách sân của chủ sân
  pages/               home, forbidden, not found
  shared/
    api/               request client, response types, ApiError
    auth/              session store, useAuth, auth types
    components/        layout, button, field, page states
    config/            env được validate
    utils/             money, pagination, asset URLs
  styles/              global.css và design tokens
  test/                test setup
e2e/                   Playwright mocked-contract smoke tests
docs/                  setup, architecture, workflow, research
```

## Biến môi trường

| Biến              | Mặc định                      | Ý nghĩa                              |
| ----------------- | ----------------------------- | ------------------------------------ |
| VITE_APP_NAME     | Sân Việt                      | Tên ứng dụng                         |
| VITE_API_BASE_URL | https://api.sanviet.vn/api/v1 | URL API mà trình duyệt gọi trực tiếp |

FE production ở `https://sanviet.vn`, BE ở `https://api.sanviet.vn`. Vite không proxy API;
browser gọi BE khác origin cả khi dev, preview và production. Không còn dùng `API_PROXY_TARGET`.
Để dùng BE local, đặt `VITE_API_BASE_URL=http://localhost:8080/api/v1` trong `.env.local`.

Các biến `VITE_*` là dữ liệu public trong bundle. Không đặt secret, JWT key hoặc
mật khẩu tài khoản vào đó. Không commit `.env.local`.
Đổi env cần restart dev server; production phải build lại. `.env.local` và biến môi trường
của CI/hosting có thể ghi đè `.env`, nên kiểm tra các nơi này nếu API vẫn trỏ đích cũ.

Production: `dist/` là static assets. Hosting FE chỉ cần TLS và fallback về index.html cho
route SPA; hosting BE tự xử lý `/api/v1` trên subdomain API. Backend phải có
`APP_CORS_ALLOWED_ORIGINS=https://sanviet.vn` và `APP_FRONTEND_BASE_URL=https://sanviet.vn`.
CORS ở backend, không cấu hình `server.cors` trên Vite để thay thế. Xem `docs/setup.md`.

## Phiên đăng nhập

- Backend hiện tại trả access token và refresh token qua JSON. FE lưu cặp token, user, sessionId và hạn access token ở localStorage để đồng bộ tab và khôi phục phiên; còn đọc sessionStorage legacy khi chưa có shared session.
- API bảo vệ gửi `Authorization: Bearer <accessToken>`. Refresh gửi JSON `{ refreshToken }`, không gửi Authorization, X-Auth-Transport hoặc Idempotency-Key. Fetch dùng `credentials: 'omit'` theo CORS backend; không dùng cookie auth.
- Web Locks tuần tự hóa login/refresh giữa các tab. Cần HTTPS (localhost được phép) và trình duyệt hỗ trợ Web Locks. Request có deadline 20 giây, chờ khóa tối đa 30 giây.
- Refresh token dùng một lần. Backend không có recovery/idempotency cho refresh: mọi lỗi sau dispatch yêu cầu đăng nhập lại, kể cả timeout, 5xx hoặc phản hồi sai. Marker fingerprint lưu trước dispatch ngăn gửi lại token đã dùng sau mất phản hồi hoặc đóng tab. Chỉ lỗi trước dispatch do storage/Web Locks mới cho phép thử khôi phục lại.
- Logout thu hồi phiên thiết bị qua Bearer, có thể refresh nếu access token hết hạn, rồi xóa trạng thái/cache local kể cả khi server lỗi. Backend quyết định quyền; không log token hoặc đặt token trong URL.
- Không cần bổ sung cookie/recovery vào backend để dùng FE này. Phiên lưu bằng placeholder `__cookie__`/`__memory__` từ bản FE cũ cần đăng nhập lại.

Không có tài khoản thử hoặc mật khẩu được ghi vào source. Dùng tài khoản đã tạo ở backend.

## Kiểm tra

```bash
npm run check
npx playwright install chromium
npm run test:e2e
```

`check` = format check + lint + TypeScript + unit/component tests + production build.
E2E dùng API mock theo contract để CI không cần backend/database và không thay dữ liệu thật.
Kết nối trực tiếp và CORS thực cần kiểm tra riêng với backend đã triển khai.

```bash
npm run format
npm run lint
npm run test:watch
npm run build
npm run preview
```

`npm run preview` dùng API URL đã đóng vào dist. Khi preview local, backend cần cho phép
origin `http://127.0.0.1:5174` hoặc `http://localhost:5174` tương ứng.

## Git và PR

Xem `docs/workflow.md`. Main giữ base đã được review, mỗi task làm trên một nhánh.
Source FE trong repo này; backend vẫn mở PR ở repo backend.

## Upload R2

Xem [shared uploads](docs/shared-uploads.md). Backend và bucket private phải được cấu hình trước khi dùng upload thật.
