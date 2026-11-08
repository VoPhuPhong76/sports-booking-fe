# Lớp dữ liệu booking/payment

Các hàm API/query bọc 10 endpoint BE đã có xử lý, không tự polling hoặc gọi
các handler reconciliation/refund còn trả `null`. Component checkout dùng các hooks
để tạo/resume payment và chuyển sang SePay; xem [checkout-sepay.md](checkout-sepay.md).
Đã có giao diện chọn lịch/tạo hold, danh sách và chi tiết booking; xem [booking-flow.md](booking-flow.md).
Contract chi tiết nằm trong [booking-payment-contract.md](booking-payment-contract.md).

## API và hooks

| API trực tiếp                                  | Hook React                      | Endpoint                              |
| ---------------------------------------------- | ------------------------------- | ------------------------------------- |
| `bookingsApi.create(request, key)`             | `useCreateBooking()`            | POST `/bookings`                      |
| `bookingsApi.mine(filters?, signal?)`          | `useMyBookings(filters?)`       | GET `/bookings/me`                    |
| `bookingsApi.list(filters?, signal?)`          | `useBookings(filters?)`         | GET `/bookings`                       |
| `bookingsApi.detail(id, signal?)`              | `useBooking(id)`                | GET `/bookings/{id}`                  |
| `bookingsApi.cancel(id, request)`              | `useCancelBooking()`            | POST `/bookings/{id}/cancellations`   |
| `paymentsApi.create(bookingId, key, request?)` | `useCreatePayment()`            | POST `/bookings/{bookingId}/payments` |
| `paymentsApi.forBooking(bookingId, signal?)`   | `useBookingPayments(bookingId)` | GET `/bookings/{bookingId}/payments`  |
| `paymentsApi.list(filters?, signal?)`          | `usePayments(filters?)`         | GET `/payments`                       |
| `paymentsApi.detail(id, signal?)`              | `usePayment(id)`                | GET `/payments/{id}`                  |
| `paymentsApi.resumeCheckout(id)`               | `useResumeCheckout()`           | POST `/payments/{id}/checkout`        |

Import API từ `@/features/bookings/api`, `@/features/payments/api`;
hooks từ `queries.ts`, models/request/filter từ `types.ts` trong feature tương ứng.
API dùng lại `apiRequest`, tự nhận bearer token, refresh theo client chung, unwrap `data`
và giữ nguyên `ApiError.code`, `status`, `fieldErrors` để UI phân nhánh.
API trực tiếp không áp dụng policy cache/guard của hooks; các component nên dùng hooks.

## Tạo booking và payment

```tsx
const createBooking = useCreateBooking()
const createPayment = useCreatePayment()

// Tạo key một lần cho thao tác và lưu cùng payload ở state của flow.
// Không đặt crypto.randomUUID() bên trong API/mutationFn hoặc mỗi lần retry.
const holdOperation = {
  idempotencyKey: crypto.randomUUID(),
  request: {
    courtId,
    slots: [{ date: '2026-11-06', startTime: '08:00', endTime: '09:00' }],
  },
}
const booking = await createBooking.mutateAsync(holdOperation)

const paymentOperation = {
  bookingId: booking.id,
  idempotencyKey: crypto.randomUUID(),
}
const checkout = await createPayment.mutateAsync(paymentOperation)
// checkout.checkout là form ký sẵn để bước UI submit; chưa chứng minh đã thu tiền.
```

Snippet minh họa nằm trong component/handler phù hợp; nơi gọi chịu trách nhiệm giữ
operation/key qua retry và, khi cần, reload. Lớp dữ liệu không tự sinh/lưu key hoặc
lưu signed form vào browser storage.

`CreatePaymentRequest.paymentMethod` cho phép `BANK_TRANSFER`,
`NAPAS_BANK_TRANSFER`, null hoặc bỏ trống. Bỏ request gửi JSON `{}` theo BE.
Resume checkout gửi POST không body và không tạo idempotency key mới.

## Cache và session

- `bookingKeys`/`paymentKeys` nằm trong `keys.ts` riêng, tránh import vòng giữa hooks.
- Mọi private query key chứa `userId`, ID tài nguyên và filters liên quan.
- Queries chỉ tự chạy khi authenticated; query chi tiết cần ID không rỗng.
  `/bookings/me` thêm điều kiện CUSTOMER; danh sách quản lý thêm PROVIDER/ADMIN.
- Các query dùng `staleTime: 0` để đọc lại eligibility khi mount; không tự bật polling.
- Mỗi mutation đặt `retry: false`, kể cả khi default của QueryClient thay đổi.
- Tạo booking invalidate các booking queries của tài khoản đó.
- Hủy booking, tạo payment và resume checkout invalidate cả booking/payment queries
  của tài khoản đó. Không cập nhật giả trạng thái payment từ kết quả hủy booking.
- Hủy thành công hủy GET chi tiết đang chạy và lưu BookingResponse vào cache trước khi
  invalidate. Nếu GET làm mới lỗi, UI vẫn giữ kết quả hủy đã được BE xác nhận.
- Không ghi PaymentCheckoutResponse vào cache Payment: hai response có contract khác nhau.
- Hooks kiểm tra tài khoản trước/sau request; kết quả đến muộn sau logout/đổi tài khoản
  bị từ chối, không invalidate cache tài khoản mới. Logout hiện có đã hủy và xóa query cache.
- BE vẫn là nơi quyết định quyền tài nguyên; `canResumeCheckout` không phải permission flag.

Khi UI bắt lỗi `409`, đọc lại tài nguyên liên quan trước khi cho thao tác tiếp,
và giữ key cũ cho request chưa rõ kết quả. API giữ nguyên lỗi BE, không tự đổi key,
chuyển lỗi thành thành công hoặc tự gọi endpoint khác.

## Giới hạn bước này

Phần UI đã dùng lớp này cho chọn slot, tạo hold, danh sách/chi tiết, countdown và submit checkout.
Đã có lịch sử/chi tiết payment và danh sách quản lý booking/payment theo quyền;
xem [payment-management.md](payment-management.md). Hooks list nhận thêm `enabled` để
chặn truy vấn khi bộ lọc không hợp lệ hoặc khi dùng chung component cho hai chế độ.
Trang kết quả đã có polling giới hạn và retry thủ công; xem [payment-result.md](payment-result.md).
Chưa có API thao tác refund/reconciliation
vì BE mới khai báo handler. Types refund hiện chỉ mô tả summary trong PaymentResponse.
Types TypeScript không thay thế runtime validation; lớp này theo cùng quy ước API
đọc sân hiện có, kiểm tra envelope/lỗi tại HTTP client và để BE validation request.
