# Sân Việt · Sports Booking Frontend

Frontend ReactJS cho đồ án quản lý đặt sân thể thao, gồm Identity, quản trị tài khoản và nền tảng tìm sân, quản lý ảnh.
Frontend độc lập, kết nối REST API Spring Boot của repository `sports-booking-be`.

## Identity và quản trị

Đã tích hợp đầy đủ 26 endpoint Identity, gồm đăng ký/xác minh email, khôi phục và đổi mật khẩu qua OTP, quản lý phiên, cập nhật hồ sơ, quản trị người dùng, vai trò và quyền. Xem [tài liệu Identity](docs/identity-integration.md) để đối chiếu endpoint, quyền truy cập và cấu hình email.

Khu vực quản trị nằm tại `/admin` và xuất hiện trong menu khi tài khoản có quyền quản trị tương ứng. Backend cần bản mới có migration V18 và trường `version`. Đặt `APP_FRONTEND_BASE_URL` của backend đúng địa chỉ frontend để liên kết kích hoạt email hoạt động.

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

Mở **http://127.0.0.1:5173**. Backend local chạy ở cổng **8080**.
Giữ terminal dev server mở. Code đổi sẽ tự cập nhật, không cần restart liên tục.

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

- Trang chủ responsive; giao diện khi backend lỗi/đang tải/chưa có dữ liệu.
- Danh sách sân với keyword/city/sportId, query params trên URL, phân trang.
- Chi tiết sân, ảnh, tiện ích, nội quy.
- Đăng nhập, đăng xuất, tải thông tin tài khoản.
- Khôi phục phiên khi reload, refresh token khi gặp 401, chỉ refresh một lần cho request đồng thời.
- Trang chủ sân mẫu liệt kê sân thuộc tài khoản; role PROVIDER.
- Shared uploader: direct PUT R2, progress/cancel/retry; quản lý ảnh sân có quyền sở hữu.
- Shared button, field, loading/error/empty state, layout, biến môi trường, alias `@/`.
- CI kiểm tra formatting, lint, typecheck, test, build và browser tests.
- PR template và hướng dẫn chia nhánh.

Đây là base để phát triển tiếp, chưa phải frontend hoàn chỉnh của toàn bộ SRS.
Chưa có giao diện đăng ký/xác minh/OTP, tìm kiếm nâng cao, chỉnh sửa thông tin sân,
booking, thanh toán hoặc quản trị. Các API backend đó có thể được thêm theo mẫu trong features.

## Cấu trúc

```text
src/
  app/                 providers, query client, router, route error
  features/
    auth/              schema, API, login/account, protected route
    courts/            types, API, queries, cards, listing/detail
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

| Biến              | Mặc định              | Ý nghĩa                         |
| ----------------- | --------------------- | ------------------------------- |
| VITE_APP_NAME     | Sân Việt              | Tên ứng dụng                    |
| VITE_API_BASE_URL | /api/v1               | Base API mà trình duyệt gọi     |
| API_PROXY_TARGET  | http://localhost:8080 | Đích backend cho proxy Vite dev |

Local: browser gọi `/api/v1` cùng origin; Vite chuyển tiếp đến Spring Boot.
Không cần sửa SecurityConfig/CORS của backend để dùng dev proxy.
`API_PROXY_TARGET` chỉ tồn tại trong cấu hình dev server, không đưa vào client bundle.

Các biến `VITE_*` là dữ liệu public trong bundle. Không đặt secret, JWT key hoặc
mật khẩu tài khoản vào đó. Không commit `.env.local`.
Đổi env cần restart dev server.

Production: `dist/` là static assets. Cần cấu hình máy chủ fallback về index.html cho
route SPA và reverse proxy `/api` tới backend, hoặc đặt VITE_API_BASE_URL là URL
backend HTTPS và cấu hình CORS backend chỉ cho origin cần thiết. Vite dev proxy không
được đóng gói vào dist. Xem `docs/setup.md`.

## Phiên đăng nhập

- Access token chỉ lưu trong memory.
- Refresh token lưu trong sessionStorage để reload cùng tab có thể khôi phục phiên.
- Logout xóa trạng thái local/cache và gọi endpoint logout nếu có access token.
- Không log token hoặc đưa vào query string.
- Role guard chỉ hỗ trợ UI; backend vẫn quyết định quyền truy cập.
- sessionStorage vẫn đọc được bởi JavaScript, không phải bảo vệ trước XSS.
  Khi nhóm nâng cấp auth production, ưu tiên refresh token trong HttpOnly Secure cookie,
  cần thay đổi backend tương ứng; không giả định backend hiện hỗ trợ cookie.

Không có tài khoản thử hoặc mật khẩu được ghi vào source. Dùng tài khoản đã tạo ở backend.

## Kiểm tra

```bash
npm run check
npx playwright install chromium
npm run test:e2e
```

`check` = format check + lint + TypeScript + unit/component tests + production build.
E2E dùng API mock theo contract để CI không cần backend/database và không thay dữ liệu thật.
Kết nối proxy và đăng nhập thật cần kiểm tra riêng với backend local.

```bash
npm run format
npm run lint
npm run test:watch
npm run build
npm run preview
```

`npm run preview` chỉ xem dist; không có dev proxy. Cần cấu hình API như production
hoặc dùng dev server khi muốn thử backend local.

## Git và PR

Xem `docs/workflow.md`. Main giữ base đã được review, mỗi task làm trên một nhánh.
Source FE trong repo này; backend vẫn mở PR ở repo backend.

## Upload R2

Xem [shared uploads](docs/shared-uploads.md). Backend và bucket private phải được cấu hình trước khi dùng upload thật.
