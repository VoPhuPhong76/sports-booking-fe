# Tiếp tục thanh toán và hủy booking

Thao tác nằm tại `/bookings/:id`; danh sách booking mở trang chi tiết để thao tác.

## Tiếp tục thanh toán

- Chỉ CUSTOMER sở hữu booking, trạng thái HELD/PENDING_PAYMENT và còn hạn.
- Khi payment PENDING có `canResumeCheckout=true` và không cần review, nút
  **Tiếp tục thanh toán** gọi `POST /payments/{id}/checkout` không body, không
  Idempotency-Key, không tạo payment hoặc attempt mới.
- Submit form SePay do BE ký, giữ nguyên thứ tự/tên/giá trị fields. Chỉ chuyển trang
  sau khi kiểm tra lại tài khoản, deadline và dữ liệu booking/payment trong cache.
- Không tự POST khi reload, Back hoặc quay về từ SePay. Xem [checkout-sepay.md](checkout-sepay.md)
  và [payment-result.md](payment-result.md).

## Hủy booking

1. Cho phép HELD/PENDING_PAYMENT/CONFIRMED; không cho CANCELLED/EXPIRED/COMPLETED.
   Deadline cục bộ không quyết định quyền hủy. CUSTOMER chỉ thấy thao tác của mình;
   PROVIDER/ADMIN thao tác trên booking đã được GET theo quyền BE. Backend vẫn kiểm tra scope.
2. Bấm **Hủy lượt đặt sân**, nhập lý do và bấm **Xác nhận hủy**. Có thể chọn
   **Giữ lịch đặt** để đóng form, không gửi request. Lý do trim, bắt buộc 1–500 ký tự.
3. Gửi `POST /bookings/{id}/cancellations` với `{version, reason}`. Dùng version
   mới nhất từ booking, không Idempotency-Key, không tự retry mutation.
4. Success lưu BookingResponse vào cache, làm mới booking lists/detail và payments
   của tài khoản hiện tại. Hiển thị trạng thái, lý do và thời điểm hủy từ BE.
   Nếu GET sau đó lỗi, vẫn giữ kết quả hủy đã xác nhận và hiển thị lỗi cập nhật riêng.
5. `409 OPTIMISTIC_LOCK_CONFLICT` tải lại booking/payment, giữ lý do. Người dùng
   kiểm tra trạng thái rồi xác nhận lại với version mới; không tự gửi lại.
6. Lỗi mạng/5xx có thể đã commit: đọc lại trước khi cho thao tác tiếp. Nếu đã CANCELLED,
   không gửi hủy lần hai. Nếu đọc lỗi, khóa thao tác đến khi cập nhật trạng thái thành công.

Form hủy đang mở khóa checkout. Trong khi đang gửi hủy, khóa checkout và cập nhật trạng thái;
trong khi đang tạo/resume checkout, khóa mở form hủy và cập nhật trạng thái. Chặn submit trùng.
Đổi tài khoản/rời trang không áp dụng kết quả đến muộn vào giao diện hay cache tài khoản khác.

Hủy giải phóng slot theo BE, không đồng nghĩa hủy giao dịch SePay hoặc hoàn tiền.
Payment có thể vẫn PENDING/SUCCEEDED; FE hiển thị riêng trạng thái này và summary refund.
ADMIN thao tác refund/reconciliation tại màn hình thanh toán riêng; xem [booking/payment/thông báo](booking-payment-notifications.md).

## Kiểm thử

`e2e/booking-actions.spec.ts` bao phủ validation/payload/version, xung đột, mất phản hồi,
lỗi GET sau hủy, khóa hành động khi chưa xác minh, chặn thao tác đồng thời, trạng thái terminal,
role/ownership và giao diện 390px/1280px. `e2e/checkout.spec.ts` kiểm tra resume chỉ gọi
endpoint checkout và form handoff SePay. Unit test xác minh cache lưu kết quả hủy từ BE.

Browser tests dùng API/gateway mock, chưa xác minh giao dịch với BE và SePay thật.
