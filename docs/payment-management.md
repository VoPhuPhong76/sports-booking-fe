# Lịch sử payment và màn quản lý

| Route                                    | Quyền                   | Nội dung                                         |
| ---------------------------------------- | ----------------------- | ------------------------------------------------ |
| `/payments`                              | CUSTOMER                | Lịch sử thanh toán của chính tài khoản           |
| `/payments/:id`                          | CUSTOMER/PROVIDER/ADMIN | Chi tiết payment theo quyền BE                   |
| `/management`                            | PROVIDER/ADMIN          | Chuyển tới quản lý booking                       |
| `/management/bookings`                   | PROVIDER/ADMIN          | Danh sách booking theo phạm vi BE                |
| `/management/payments`                   | PROVIDER/ADMIN          | Danh sách payment theo phạm vi BE                |
| `/admin/bookings`, `/admin/bookings/:id` | ADMIN                   | Danh sách/chi tiết booking trong layout quản trị |
| `/admin/payments`, `/admin/payments/:id` | ADMIN                   | Danh sách/chi tiết payment trong layout quản trị |

Các URL `/management/*` và chi tiết công khai ở trên được giữ để tương thích,
nhưng tài khoản ADMIN tự chuyển sang URL `/admin/...` tương ứng. ADMIN không dùng
header/footer khách hàng; link danh sách, chi tiết và quay lại cùng bộ lọc đều nằm
trong portal quản trị. Trong portal này không hiển thị checkout hoặc đặt lại sân,
kể cả tài khoản đồng thời có vai trò CUSTOMER. PROVIDER tiếp tục dùng `/management`.

Menu chính có Thanh toán của tôi và Quản lý đặt sân theo role. Hai tab quản lý chuyển
giữa booking và payment; chi tiết dùng chung các trang đã có. Role guard chỉ kiểm soát
UI, BE quyết định scope tài nguyên và trả 404 khi tài nguyên ngoài phạm vi.

## Lịch sử cá nhân

`GET /payments` luôn gửi `customerId` lấy từ phiên đăng nhập, kể cả tài khoản có nhiều role.
Query `customerId` do người dùng thêm trên URL không được dùng để đổi phạm vi lịch sử cá nhân.
Không tải chi tiết từng booking để dựng danh sách payment; tránh phát sinh N+1 request.

- Lọc status, bookingId, ngày tạo thanh toán và phân trang 20 mục.
- URL `from`/`to` là ngày YYYY-MM-DD, bao gồm cả ngày cuối theo giờ Việt Nam.
  FE đổi sang ISO instants `[from, to)` cho BE. Ví dụ chọn 05/11/2026 đến 05/11/2026
  gửi `from=2026-11-04T17:00:00.000Z`, `to=2026-11-05T17:00:00.000Z`.
- Áp dụng/xóa bộ lọc về trang đầu. Back/Forward/reload giữ bộ lọc theo URL.
- UUID/status/ngày sai hoặc trùng query parameter hiển thị lỗi và không gọi list API;
  không âm thầm bỏ bộ lọc để tải phạm vi rộng hơn. Ngày đầu lớn hơn ngày cuối bị chặn.
- Có trạng thái loading/error/retry/empty và nút cập nhật; không tự polling.

## Chi tiết payment

`GET /payments/{id}` hiển thị amount, status, thời gian tạo/settle/cập nhật, attempts
(attemptNumber giảm dần), transactions và refund summary. Các lần thử, giao dịch và
hoàn tiền có trạng thái riêng. UNKNOWN/REVIEW_REQUIRED hiển thị cần kiểm tra.

Payment SUCCEEDED chỉ khẳng định đã ghi nhận thanh toán, không khẳng định booking CONFIRMED.
Không suy luận đã hoàn tiền từ booking CANCELLED. ADMIN có đối soát và tạo yêu cầu hoàn tiền;
khách/chủ sân chỉ đọc thông tin tài chính. Link **Xem booking và thao tác** mở
trang booking hiện có để kiểm tra điều kiện thanh toán/hủy bằng dữ liệu mới nhất.

Mã payment sai định dạng không gọi API. 404 không hiện dữ liệu giao dịch. Link từ danh sách
giữ đường quay lại cùng bộ lọc; khi vào trực tiếp, quay về lịch sử hoặc quản lý theo role.
Trang kết quả SePay và mục thanh toán trong booking cũng có link mở chi tiết payment.

## Quản lý

- Booking gọi `GET /bookings`: lọc status, date (ngày chơi), customerId và courtId.
  PROVIDER chỉ nhận booking trong phạm vi sân của mình; ADMIN xem phạm vi toàn hệ thống.
- Payment gọi `GET /payments`: lọc status, bookingId, customerId và ngày tạo.
  Không ép `customerId` hiện tại; BE áp dụng quyền CUSTOMER/PROVIDER/ADMIN tương ứng.
  Với tài khoản nhiều role, phạm vi payment có thể gồm thanh toán cá nhân lẫn sân quản lý.
- Cả hai danh sách phân trang 20 mục, có cập nhật thủ công và bộ lọc theo URL.
- Mở booking để hủy theo version; success invalidate các danh sách liên quan. Link quay lại
  khôi phục bộ lọc/trang cũ, lấy dữ liệu mới. Không có thao tác thay đổi status booking tùy ý.
- ADMIN dùng đối soát và 7 API quản lý refund đã được backend triển khai. Xem [luồng booking/payment/thông báo](booking-payment-notifications.md).

## Kiểm thử

`src/shared/utils/record-filters.test.ts` kiểm tra khoảng ngày Việt Nam, UUID/bộ lọc trùng
và đường quay lại danh sách. `e2e/payment-management.spec.ts` kiểm tra lịch sử cá nhân
với nhiều role, bộ lọc/phân trang/Back, payment detail, review/refund, role guard, 404,
error/retry/empty, luồng hủy từ quản lý và giao diện ở 390px/1280px.

Browser tests dùng API mock theo contract. Scope dữ liệu thực và kết nối BE/SePay cần
xác minh với backend chạy thật; các test này không tạo giao dịch hoặc hoàn tiền thật.
