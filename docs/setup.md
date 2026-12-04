# Thiết lập môi trường frontend

## 1. Công cụ

Node.js 24.14.1 / npm 11 đã có trên máy thiết lập ban đầu.
VS Code mở bằng `code G:\sports-booking-fe`.
Extension gợi ý nằm trong `.vscode/extensions.json`.

Dùng **Git Bash**:

```bash
cd /g/sports-booking-fe
node --version
npm --version
npm ci
cp .env.example .env.local
npm run dev
```

Hoặc **PowerShell**:

```powershell
Set-Location G:\sports-booking-fe
node --version
npm.cmd --version
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Không copy đè env của bạn nếu đã cấu hình trước đó.

## 2. Backend local

Giữ backend Spring Boot chạy cổng 8080 ở terminal riêng.
FE dev server chạy http://localhost:5173, port cố định để phát hiện xung đột rõ ràng.
Đặt `VITE_API_BASE_URL=http://localhost:8080/api/v1` trong `.env.local` rồi restart Vite.
Browser gọi trực tiếp backend khác origin, không có Vite proxy. Backend local cần:

```dotenv
APP_FRONTEND_BASE_URL=http://localhost:5173
APP_CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174
```

Nạp các biến vào môi trường backend và restart backend. Nếu dùng API từ xa, origin dev
cũng phải được cho phép trên backend từ xa. Mặc định `.env.example` trỏ API production;
production chỉ cho phép `https://sanviet.vn`, nên dùng backend dev cho phát triển local.

Nếu backend chưa chạy, trang chủ vẫn hiển thị; phần dữ liệu trả thông báo lỗi và nút thử lại.
Không tự sinh dữ liệu sân giả trong ứng dụng.

### API trả 403 khi mở web local

Mở đúng `http://localhost:5173` như địa chỉ Vite in ra. `http://127.0.0.1:5173` là
origin khác dù cùng trỏ về máy này. Nếu backend chỉ cho phép localhost, request từ
127.0.0.1 sẽ nhận `403` với body `Invalid CORS request`, kể cả API công khai `/sports`.
Đăng nhập lại không xử lý được lỗi CORS này.

Nếu cần dùng cả hai địa chỉ, thêm cả hai vào `APP_CORS_ALLOWED_ORIGINS` của backend
đang triển khai rồi restart/recreate backend. Không dùng wildcard hoặc tắt CORS.
Kiểm tra GET công khai và preflight mà không cần tài khoản:

```powershell
curl.exe -i https://56.10.184.33/api/v1/sports -H "Origin: http://localhost:5173"
curl.exe -i -X OPTIONS https://56.10.184.33/api/v1/auth/login `
  -H "Origin: http://localhost:5173" `
  -H "Access-Control-Request-Method: POST" `
  -H "Access-Control-Request-Headers: content-type"
```

Thay URL API bằng `VITE_API_BASE_URL` thực tế của môi trường. Phản hồi cần có
`Access-Control-Allow-Origin: http://localhost:5173`. E2E dùng API mock nên không
xác nhận allowlist CORS trên server thật.

Kiểm tra thật:

1. Mở FE và chờ danh sách môn từ GET /api/v1/sports.
2. Mở /courts; tìm một tên sân có trong database.
3. Mở chi tiết; kiểm tra ảnh API được tải từ origin backend, ảnh R2 từ URL ký sẵn.
4. Đăng nhập bằng tài khoản đã xác minh, xem /account.
5. Dùng PROVIDER xem /provider.
6. Reload /account dùng lại access token còn hạn; khi access hết hạn, FE refresh một lần và lưu cặp token mới. Nếu refresh mất phản hồi hoặc lỗi sau khi gửi, cần đăng nhập lại.
7. Đăng xuất rồi mở /account, phải chuyển sang /login.

## 3. API contract

Request dùng `apiRequest<T>`, chỉ truyền đường dẫn dưới base API:

```ts
const data = await apiRequest<User>('/users/me', { signal })
const result = await apiRequest<TokenResponse>('/auth/login', {
  method: 'POST',
  json: { email, password },
  auth: false,
})
```

Trả về `data` đã bỏ envelope. Error dùng `ApiError` có status, code, fieldErrors.
204 trả undefined. AbortSignal được chuyển tiếp.
Upload dùng FormData ở tùy chọn body; không tự đặt Content-Type cho FormData.
Binary dùng apiBlob.

API công khai truyền `auth: false` để không gửi JWT không cần thiết.
Không dùng fetch rải rác trong component; đặt endpoint trong feature/api.ts.

## 4. Deploy static

FE ở `https://sanviet.vn`, BE ở `https://api.sanviet.vn`. Trước khi build:

```dotenv
VITE_API_BASE_URL=https://api.sanviet.vn/api/v1
```

Build: `npm ci && npm run build`. Thư mục deploy: `dist`. URL API được đóng vào bundle;
kiểm tra `.env.local`, `.env.production.local` và biến môi trường CI/hosting không trỏ đích cũ.

Hosting FE cấu hình TLS cho `sanviet.vn` và SPA fallback:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

FE không proxy `/api`. Hosting BE phải phục vụ API tại `api.sanviet.vn` với TLS hợp lệ;
reverse proxy phía BE giữ nguyên `/api/v1` khi chuyển vào Spring Boot.

Đặt các biến sau vào env file đang được deployment BE sử dụng và restart/recreate BE:

```dotenv
APP_FRONTEND_BASE_URL=https://sanviet.vn
APP_CORS_ALLOWED_ORIGINS=https://sanviet.vn
```

`APP_FRONTEND_BASE_URL` dùng cho link email. `APP_CORS_ALLOWED_ORIGINS` là danh sách
origin phân cách dấu phẩy, không có path hoặc dấu `/` cuối. `https://www.sanviet.vn`
không tự được cho phép; chỉ bổ sung nếu FE thực sự chạy tại hostname đó.

Backend đã cho phép các method GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS và các header
Authorization, Content-Type, Accept, Idempotency-Key, Last-Event-ID; không bật cookie
credentials. Để Spring Security xử lý CORS/OPTIONS, không thêm header CORS trùng ở Nginx.

Kiểm tra preflight trên BE sau deploy:

```powershell
curl.exe -i -X OPTIONS https://api.sanviet.vn/api/v1/auth/login `
  -H "Origin: https://sanviet.vn" `
  -H "Access-Control-Request-Method: POST" `
  -H "Access-Control-Request-Headers: content-type"
```

Phản hồi cần có `Access-Control-Allow-Origin: https://sanviet.vn`, cho phép POST và
Content-Type; không cần Access-Control-Allow-Credentials. Kiểm tra thêm PATCH `/users/me`
với Authorization và POST `/bookings` với Authorization, Content-Type, Idempotency-Key.

Đường dẫn ảnh backend trả về `/api/v1/...` được `assetUrl` resolve sang origin BE.
R2 có CORS riêng; xem `docs/shared-uploads.md`. DNS, chứng chỉ TLS và env trên server
deploy phải được áp dụng ở hạ tầng thực, không thay đổi chỉ bằng build FE.
Không publish Vite dev server làm server production.
