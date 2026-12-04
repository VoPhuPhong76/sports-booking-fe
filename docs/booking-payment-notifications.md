# Booking, payment và thông báo

Cập nhật ngày 04/12/2026, đối chiếu controller, DTO và service trong `../sports-booking-be`.

## Luồng khách hàng

1. Trang sân đọc `GET /courts/{id}/availability?date=...`, hiển thị giá và lý do slot không đặt được. Availability tải lại mỗi 30 giây, khi quay lại cửa sổ, có mạng trở lại và nhận thông báo booking.
2. Khách chọn tối đa 20 slot trong ngày. Ngày/lựa chọn nằm trên URL; đăng nhập giữ đường dẫn quay lại. Chỉ CUSTOMER tạo hold.
3. `POST /bookings` gửi nguyên payload và `Idempotency-Key`. Thao tác lưu theo tài khoản/sân/lựa chọn. Nếu chưa nhận được kết quả và reload, khối **Kiểm tra yêu cầu giữ chỗ trước** cho phép replay đúng yêu cầu dù availability đã trả HELD. Không mở slot HELD cho yêu cầu mới.
4. Chi tiết booking hiển thị giá snapshot, khung giờ, đếm ngược và trạng thái backend. Checkout dùng tạo/resume hiện có, form SePay ký số được gửi nguyên thứ tự. Trạng thái UNKNOWN/REVIEW_REQUIRED khóa thanh toán tiếp.
5. Trang kết quả đọc payment và booking mỗi 3 giây, tối đa 60 giây; timeout cho kiểm tra lại thủ công. Redirect không phải bằng chứng thanh toán thành công. IPN, settlement và expiry do backend xử lý.
6. Hủy booking gửi version và lý do, đọc lại dữ liệu khi xung đột hoặc chưa rõ kết quả. Hủy không tự hoàn tiền.
7. Với booking COMPLETED, khách sở hữu có thể tạo, xem, sửa và xóa đánh giá. Mỗi booking chỉ có một đánh giá; xóa không cho tạo lại. Trang sân hiển thị feed/điểm đánh giá; chủ sân sở hữu có thể trả lời. Thao tác đánh giá gửi version mới nhất.

### Nhắc tiếp tục booking chưa thanh toán

Khách đăng nhập có thẻ nổi sau khi rời luồng đặt/thanh toán, gồm mã booking, số tiền, đếm ngược và nút **Tiếp tục** mở lại chi tiết booking. Có thể thu gọn/mở lại. Thẻ lấy `GET /bookings/me` với hai trạng thái HELD/PENDING_PAYMENT, đọc các trang dữ liệu, kiểm tra ownership và ưu tiên booking có deadline gần nhất; không phụ thuộc localStorage nên vẫn hiện sau reload hoặc đăng nhập lại.

Danh sách kiểm tra mỗi 15 giây, khi có mạng/quay lại cửa sổ và khi cache booking bị invalidate bởi mutation/thông báo. Các đọc booking/payment đã có trong cache được quan sát để ẩn ngay booking vừa thanh toán/hủy, tránh dùng lại snapshot danh sách cũ. Trạng thái UNKNOWN/REVIEW_REQUIRED chuyển nhãn sang kiểm tra kết quả.

Thẻ ẩn ở trang chi tiết sân/booking/payment đang thao tác, khi hết hạn thanh toán hoặc backend đã xác nhận/hủy/hết hạn/hoàn tất. Hết deadline chỉ ẩn lời nhắc trả tiền, không tự sửa trạng thái booking. Logout/đổi tài khoản bỏ thẻ và tách cache; PROVIDER thuần và ADMIN không gọi API booking cá nhân từ tính năng này. Nút Tiếp tục không tạo hold, không gọi checkout và không tự điều hướng sang SePay.

## Chủ sân và quản trị

- Danh sách quản lý booking/payment giữ bộ lọc, phân trang và đường quay lại theo workspace.
- PROVIDER/ADMIN mở booking CONFIRMED và xác nhận hoàn tất sau khi tất cả slot kết thúc: `POST /bookings/{id}/completion`, không body/version. Không tự hoàn tất theo đồng hồ frontend; backend quyết định điều kiện và quyền cuối cùng.
- ADMIN mở chi tiết payment để gọi `POST /payments/{id}/reconciliation`. HTTP 202 chỉ là tiếp nhận kết quả tra cứu; UI tải lại payment/booking trong tối đa 60 giây để theo dõi worker, không tự gọi đối soát lặp lại. `nextReconcileAt` được dùng để hạn chế thao tác sớm.

## Hoàn tiền thủ công

Trang `/admin/refunds` và `/admin/refunds/:id` chỉ dành cho ADMIN.

| Thao tác                                   | API                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------- |
| Tạo từ giao dịch PAYMENT/APPROVED bằng VND | `POST /payments/refunds` + Idempotency-Key                           |
| Danh sách/lọc/phân trang                   | `GET /payments/refunds`                                              |
| Chi tiết                                   | `GET /payments/refunds/{id}`                                         |
| Bắt đầu xử lý                              | `POST /payments/refunds/{id}/processing` + version                   |
| Ghi nhận đã chuyển tiền                    | `POST /payments/refunds/{id}/completion` + version + Idempotency-Key |
| Từ chối trước khi xử lý                    | `POST /payments/refunds/{id}/rejection` + version + reason           |
| Hủy trước khi xử lý                        | `POST /payments/refunds/{id}/cancellation` + version + reason        |

Tạo yêu cầu kiểm tra phần còn có thể hoàn: tiền receipt trừ REQUESTED, PROCESSING và COMPLETED. Backend khóa/kiểm tra lại ngân sách. Sau PROCESSING chỉ hiện thao tác hoàn tất, yêu cầu mã chuyển tiền và xác nhận đã chuyển tiền bên ngoài hệ thống.

Chứng từ PNG/JPEG tùy chọn dùng Shared Upload với purpose `REFUND_EVIDENCE`, resourceId đúng refund ID. Upload/xem ảnh chấp nhận presigned URL R2 và Amazon S3, không gửi JWT/cookie đến storage. Khi upload chứng từ đang chạy, khóa xác nhận hoàn tất. Backend claim chứng từ cùng transaction completion; không có API xem công khai chứng từ hoàn tiền.

Yêu cầu tạo/hoàn tất refund được lưu theo tài khoản và thao tác. Lỗi mạng/5xx hoặc đổi phiên giữ nguyên body và key; reload khôi phục form khóa chỉnh sửa và cho kiểm tra lại yêu cầu cũ. Lỗi nghiệp vụ xác định cho chỉnh sửa sau khi đã đọc lại dữ liệu. Không tự retry mutation tài chính; không thay version/body của một lần completion chưa rõ kết quả.

## Thông báo

- Bấm chuông trên header mở dropdown ngay tại trang hiện tại, không điều hướng và không có trang inbox riêng. Dropdown có danh sách cuộn, phân trang, cập nhật, đánh dấu một/tất cả đã đọc; Escape hoặc bấm ra ngoài đóng danh sách. Dữ liệu danh sách chỉ tải khi mở; số chưa đọc và SSE vẫn cập nhật nền.
- Chỉ bấm một thông báo mới đánh dấu đã đọc rồi mở booking/payment tương ứng trong workspace. Đóng dropdown hoặc chuyển trang trong lúc chờ phản hồi sẽ hủy ý định điều hướng đến muộn. Lỗi đánh dấu đọc giữ dropdown để thử lại. Các URL inbox cũ chuyển về trang chủ/dashboard.
- REST: `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read`, `PATCH /notifications/read-all`.
- `GET /notifications/stream` dùng fetch streaming với Bearer header, Accept `text/event-stream`, không dùng token trên URL. HTTP client xử lý refresh token như REST.
- `ready`, `notification.sync` và `notification.changed` chỉ là tín hiệu đọc lại REST. UI gộp tín hiệu trong 200 ms, cập nhật inbox/count và cache booking/payment/availability; không suy diễn trạng thái tài chính từ SSE.
- Có reconnect với backoff tối đa 30 giây, dừng stream khi tab ẩn/offline, nối lại và đồng bộ khi quay lại. Logout/đổi phiên hủy reader và timer; dữ liệu cache theo user. REST kiểm tra mỗi 30 giây nếu kết nối trực tiếp không khả dụng.
- Backend tạo thông báo/email từ booking.confirmed, booking.cancelled, booking.expired. SSE không có replay; reconnect luôn đồng bộ REST. Gửi email và vận hành queue/outbox thuộc backend.

## Xác minh

- Unit: hợp đồng refund/reconciliation, khôi phục key theo tài khoản, allowlist storage, parser SSE theo chunk UTF-8/CRLF, refresh Bearer và hủy reader.
- Browser: `e2e/booking-workflow.spec.ts` kiểm tra hold mất phản hồi, completion theo quyền/thời gian, refund/version/ngân sách/idempotency/chứng từ S3, inbox/SSE/reconnect, đánh giá và giao diện 390/1280px.
- Các bộ checkout, kết quả thanh toán, booking actions, payment management, upload và identity hiện có tiếp tục chạy kiểm tra hồi quy.
- Các kiểm thử dùng API và gateway giả lập. Chưa thực hiện giao dịch thật hoặc xác minh bản backend đang deploy.
