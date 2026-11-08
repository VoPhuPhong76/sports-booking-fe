# Contract và luồng booking/payment

Rà soát ngày 05/11/2026 từ source local `sports-booking-be` và `sports-booking-fe`.
Đây là phân tích tĩnh controller, DTO, service, domain và cấu hình; chưa gọi BE hoặc chạy giao dịch SePay.
Code thực thi được ưu tiên khi tài liệu API khác code. Phần tích hợp FE đã có lớp dữ liệu
và luồng chọn lịch/danh sách/chi tiết; xem [booking-flow.md](booking-flow.md).

## 1. Phạm vi thực tế

| Nhóm           | Đã có xử lý                                                                                                                 | Chưa có xử lý HTTP                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Booking        | Tạo hold, danh sách của tôi, danh sách quản lý, chi tiết, hủy: 5 endpoint                                                   | Chưa thấy endpoint/worker gọi hoàn tất booking thành `COMPLETED` |
| Payment cho FE | Tạo checkout, đọc theo booking, danh sách, chi tiết, resume: 5 endpoint                                                     | Reconciliation: 1 handler trả `null`                             |
| SePay          | Nhận IPN, lưu inbox, worker xử lý và xác nhận booking                                                                       | Chưa có SePay query/cancel client hoàn chỉnh trong luồng đã đọc  |
| Refund         | Domain/DTO đã có                                                                                                            | Cả 7 handler refund đều trả `null`                               |
| FE             | Auth, đọc sân/ảnh, lớp dữ liệu booking/payment, chọn lịch/tạo hold, danh sách/chi tiết booking, checkout và kết quả/polling | Chưa có lịch sử payment riêng hoặc quản trị booking              |

## 2. Quy ước contract chung

- Base path: `/api/v1`. Các path trong tài liệu bên dưới được viết tương đối với base này.
- Các endpoint booking/payment cho FE cần `Authorization: Bearer <access-token>`.
- POST có JSON cần `Content-Type: application/json`.
- UUID là chuỗi; enum phân biệt hoa/thường và dùng giá trị viết hoa.
- Ngày chọn sân: `YYYY-MM-DD`; giờ: `HH:mm` hoặc biểu diễn `LocalTime` tương ứng. Chúng được BE diễn giải theo `BOOKING_ZONE_ID`, mặc định `Asia/Ho_Chi_Minh`.
- Timestamp response và bộ lọc payment là ISO-8601 instant, ví dụ `2026-11-06T01:00:00Z`. FE chuyển sang múi giờ hiển thị.
- Tiền là `BigDecimal` ở BE, serialize thành JSON number theo mapper mặc định. Luồng thanh toán chỉ chấp nhận VND, số tiền nguyên dương. Giá và hạn thanh toán do BE quyết định.
- Header `Idempotency-Key`: bắt buộc khi tạo booking/tạo payment; không trắng, tối đa 100 ký tự. FE giữ nguyên key và payload khi retry cùng một thao tác, không sinh key mới sau mỗi lần thử mạng.

Success envelope:

```json
{
  "code": "SUCCESS",
  "message": "Request processed successfully",
  "data": {},
  "timestamp": "2026-11-05T03:00:00Z",
  "path": "/api/v1/bookings/..."
}
```

Danh sách phân trang có `data` như sau, không phải `content` của Spring Page:

```json
{
  "items": [],
  "pagination": {
    "page": 0,
    "size": 20,
    "totalElements": 0,
    "totalPages": 0,
    "hasNext": false,
    "hasPrevious": false
  }
}
```

Error envelope không có `data`; `fieldErrors` chỉ xuất hiện khi có:

```json
{
  "timestamp": "2026-11-05T03:00:00Z",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "path": "/api/v1/bookings",
  "fieldErrors": { "slots": "..." }
}
```

Lỗi chung: `401 AUTHENTICATION_REQUIRED`; `403 ACCESS_DENIED`; `400 MISSING_HEADER`, `MISSING_PARAMETER`, `INVALID_PARAMETER`, `MALFORMED_JSON`, `VALIDATION_FAILED`. Validation DTO có thể chặn trước service nên không phải mọi payload sai đều trả mã nghiệp vụ.

FE hiện có `apiRequest<T>()` để thêm token, refresh token và unwrap `data`. Hàm này hỗ trợ truyền `headers` cho idempotency key; không cần viết lại HTTP client. IPN dùng response riêng và không đi qua client này.

Nguồn: [ApiResponse](../../sports-booking-be/src/main/java/dev/booking/sports/shared/api/ApiResponse.java), [PageResponse](../../sports-booking-be/src/main/java/dev/booking/sports/shared/api/PageResponse.java), [Pagination](../../sports-booking-be/src/main/java/dev/booking/sports/shared/api/Pagination.java), [GlobalExceptionHandler](../../sports-booking-be/src/main/java/dev/booking/sports/shared/exception/GlobalExceptionHandler.java), [FE client](../src/shared/api/client.ts).

## 3. Quyền và phạm vi dữ liệu

| Người dùng | Booking/payment có thể đọc                                               | Thao tác                                                       |
| ---------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| CUSTOMER   | Booking của chính mình và payment tương ứng                              | Tạo hold, tạo/resume checkout của mình, hủy booking của mình   |
| PROVIDER   | Booking mà người đó sở hữu tất cả sân được tham chiếu; payment tương ứng | Danh sách quản lý, xem chi tiết, hủy booking trong phạm vi     |
| ADMIN      | Toàn bộ                                                                  | Xem/quản lý booking; các API reconciliation/refund còn là stub |

Một tài khoản có nhiều role được xét theo các nhánh quyền phù hợp. Riêng `GET /bookings` yêu cầu PROVIDER hoặc ADMIN; CUSTOMER dùng `/bookings/me`. POST tạo/resume payment vẫn yêu cầu CUSTOMER và sở hữu booking, dù ADMIN đọc được payment.

Chi tiết booking không tồn tại hoặc ngoài phạm vi đều trả `404 BOOKING_NOT_FOUND`. Chi tiết/resume payment tương tự trả `404 PAYMENT_NOT_FOUND`. `GET /bookings/{bookingId}/payments` kiểm tra booking trước, nên ngoài phạm vi trả `BOOKING_NOT_FOUND`, không trả mảng rỗng.

Nguồn: [BookingAccessPolicy](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingAccessPolicy.java), [BookingPaymentFacadeAdapter](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingPaymentFacadeAdapter.java), [PaymentQueryService](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentQueryService.java).

## 4. API lịch sân phục vụ bước chọn slot

### GET `/courts/{id}/schedule?date=YYYY-MM-DD`

Public, không cần đăng nhập. `id` là UUID, `date` bắt buộc. Success `200`, `data`:

```json
{
  "courtId": "11111111-1111-1111-1111-111111111111",
  "date": "2026-11-06",
  "currency": "VND",
  "slots": [
    {
      "startTime": "08:00:00",
      "endTime": "09:00:00",
      "totalPrice": 100000,
      "priceConfigured": true,
      "closed": false
    }
  ]
}
```

Chỉ sân ACTIVE được đọc; sân không tồn tại/không ACTIVE trả `404 COURT_NOT_FOUND`. Không có giờ mở cửa phù hợp có thể nhận `slots: []`.

FE có thể cho chọn slot có giá, không đóng cửa và còn ở tương lai. API này **không kiểm tra slot đã bị giữ/đặt**. `closed: false` không đồng nghĩa còn chỗ. `GET /courts/search` cũng không kiểm tra booking conflict. Quyết định còn chỗ nằm ở `POST /bookings`; phải xử lý `409 BOOKING_SLOT_UNAVAILABLE`.

Các slot chọn phải khớp từng slot cấu hình; nếu lịch có 08–09 và 09–10, gửi hai slot riêng, không tự gộp thành 08–10.

Nguồn: [CourtScheduleController](../../sports-booking-be/src/main/java/dev/booking/sports/court/api/controller/CourtScheduleController.java), [CourtScheduleService](../../sports-booking-be/src/main/java/dev/booking/sports/court/application/CourtScheduleService.java), [CourtSearchController](../../sports-booking-be/src/main/java/dev/booking/sports/court/api/controller/CourtSearchController.java).

## 5. Booking: contract từng endpoint

### POST `/bookings`

- Role: CUSTOMER. Header `Idempotency-Key` bắt buộc.
- Body: `courtId` bắt buộc; `slots` gồm 1–20 phần tử, mỗi phần tử có `date`, `startTime`, `endTime` bắt buộc.

```json
{
  "courtId": "11111111-1111-1111-1111-111111111111",
  "slots": [
    { "date": "2026-11-06", "startTime": "08:00", "endTime": "09:00" },
    { "date": "2026-11-06", "startTime": "09:00", "endTime": "10:00" }
  ]
}
```

BE sắp xếp slot theo ngày/giờ; yêu cầu start < end, không trùng/đè lên nhau, thời điểm bắt đầu phải ở tương lai. Các slot phải cùng sân nhưng có thể khác ngày. Mỗi slot phải khớp lịch, có giá và không đóng cửa. Không gửi tổng tiền từ FE.

Success `201`, `data: BookingResponse`, booking và slots ban đầu là `HELD`. `holdExpiresAt = min(thời điểm tạo + BOOKING_HOLD_DURATION, thời điểm slot đầu tiên bắt đầu)`; mặc định thời gian hold 10 phút.

Replay cùng customer + key + lựa chọn đã chuẩn hóa trả booking cũ với trạng thái hiện tại, kể cả đã hủy/hết hạn; không tạo hold mới và không gia hạn. Đổi thứ tự slot không tạo lựa chọn khác. Cùng key nhưng khác sân/slot trả `409 IDEMPOTENCY_KEY_REUSED`.

Các lỗi chính:

| HTTP/code                             | Nguyên nhân                                | Xử lý FE                                              |
| ------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| 400 `INVALID_BOOKING_SLOTS`           | Sai khoảng giờ, chồng slot, slot ở quá khứ | Yêu cầu sửa lựa chọn                                  |
| 409 `BOOKING_SLOT_NOT_BOOKABLE`       | Không khớp lịch, đóng cửa hoặc thiếu giá   | Tải lại lịch                                          |
| 409 `BOOKING_SLOT_UNAVAILABLE`        | Slot đang bị khóa/đã có booking chiếm      | Thông báo chọn lại; lịch hiện chưa hiển thị occupancy |
| 409 `IDEMPOTENCY_REQUEST_IN_PROGRESS` | Request cùng key đang được xử lý           | Thử lại có kiểm soát với cùng key/payload             |
| 409 `IDEMPOTENCY_KEY_REUSED`          | Key đã gắn với lựa chọn khác               | Sửa quản lý key của thao tác                          |

### GET `/bookings/me`

CUSTOMER; success `200`, `data: PageResponse<BookingResponse>`.

| Query    | Kiểu/ý nghĩa                                                                | Mặc định  |
| -------- | --------------------------------------------------------------------------- | --------- |
| `status` | `HELD`, `PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `EXPIRED`, `COMPLETED` | Không lọc |
| `date`   | Ngày có bất kỳ slot nào giao với ngày đó theo booking timezone              | Không lọc |
| `page`   | Số nguyên >= 0                                                              | 0         |
| `size`   | Số nguyên 1–100                                                             | 20        |

Sắp xếp `createdAt DESC, id DESC`. Mỗi item có đủ tất cả slot, kể cả khi dùng bộ lọc ngày. Sai phân trang trả `400 INVALID_BOOKING_PAGINATION`.

### GET `/bookings`

PROVIDER/ADMIN; success `200`, `data: PageResponse<BookingResponse>`. Có tất cả query của `/bookings/me`, thêm `customerId?: UUID`, `courtId?: UUID`.

ADMIN xem toàn bộ phù hợp bộ lọc. PROVIDER chỉ nhận booking trong phạm vi sân của mình; lọc `courtId` không thuộc mình hoặc không có sân trả trang rỗng. Bộ lọc không mở rộng quyền.

### GET `/bookings/{id}`

CUSTOMER/PROVIDER/ADMIN theo phạm vi tài nguyên. Không body/query. Success `200`, `data: BookingResponse`; ngoài phạm vi/không tồn tại trả `404 BOOKING_NOT_FOUND`.

### POST `/bookings/{id}/cancellations`

CUSTOMER/PROVIDER/ADMIN theo phạm vi tài nguyên. Không yêu cầu idempotency header.

```json
{ "version": 0, "reason": "Thay đổi lịch chơi" }
```

- `version`: bắt buộc, số nguyên >= 0, lấy từ BookingResponse mới nhất.
- `reason`: bắt buộc, không trắng, tối đa 500 ký tự.
- Chỉ hủy `HELD`, `PENDING_PAYMENT`, `CONFIRMED`.
- Success `200`, trả BookingResponse cập nhật; booking và tất cả slot thành `CANCELLED`, slot được giải phóng, có sự kiện `booking.cancelled`.
- Sai version trả `409 OPTIMISTIC_LOCK_CONFLICT`: tải lại booking trước khi người dùng thử tiếp.
- Đã `CANCELLED`, `EXPIRED`, `COMPLETED` trả `409 BOOKING_CANCELLATION_NOT_ALLOWED`. Gửi hủy lần nữa không phải replay thành công.
- Hiện service chỉ cập nhật booking/slots và outbox; không gọi SePay hủy giao dịch, không tự hoàn tiền, không đồng bộ trạng thái payment.

Nguồn: [BookingController](../../sports-booking-be/src/main/java/dev/booking/sports/booking/api/controller/BookingController.java), [request DTO](../../sports-booking-be/src/main/java/dev/booking/sports/booking/api/dto/request/CreateBookingHoldRequest.java), [BookingCreateService](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingCreateService.java), [BookingQueryService](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingQueryService.java), [BookingCancellationService](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingCancellationService.java).

## 6. BookingResponse

| Field                                       | Kiểu JSON             | Ý nghĩa                    |
| ------------------------------------------- | --------------------- | -------------------------- |
| `id`, `customerId`                          | UUID string           | Định danh                  |
| `bookingCode`                               | string                | Mã hiển thị                |
| `totalAmount`, `currency`                   | number, string        | Tổng giá snapshot từ BE    |
| `status`                                    | BookingStatus         | Trạng thái booking         |
| `holdExpiresAt`                             | instant               | Hạn hold gốc               |
| `confirmedAt`, `cancelledAt`, `completedAt` | instant hoặc null     | Các mốc nghiệp vụ          |
| `cancelledBy`                               | UUID hoặc null        | Người hủy                  |
| `cancellationReason`                        | string hoặc null      | Lý do hủy                  |
| `version`                                   | integer               | Optimistic locking cho hủy |
| `createdAt`                                 | instant               | Ngày tạo                   |
| `slots`                                     | BookingSlotResponse[] | Tất cả slot của booking    |

Mỗi slot gồm `id`, `courtId`, `startAt`, `endAt`, `priceAmount`, `currency`, `status`, `version`. Slot dùng các trạng thái cùng tên với booking. Response không có tên sân/địa chỉ; FE cần đọc court nếu cần hiển thị chúng.

Nguồn: [BookingResponse](../../sports-booking-be/src/main/java/dev/booking/sports/booking/api/dto/response/BookingResponse.java), [BookingSlotResponse](../../sports-booking-be/src/main/java/dev/booking/sports/booking/api/dto/response/BookingSlotResponse.java).

## 7. Payment: contract từng endpoint

### POST `/bookings/{bookingId}/payments`

CUSTOMER sở hữu booking. Header `Idempotency-Key` bắt buộc. Body JSON bắt buộc, có thể gửi `{}`:

```json
{ "paymentMethod": "BANK_TRANSFER" }
```

`paymentMethod` tùy chọn/null hoặc `BANK_TRANSFER`, `NAPAS_BANK_TRANSFER`. Khi bỏ trống, BE không thêm field này vào form, để gateway cho chọn. `CARD` hiện bị DTO/service từ chối, dù tài liệu payment cũ còn ghi nhận giá trị này.

Điều kiện và tác động:

1. Khóa booking của customer; booking phải `HELD` hoặc `PENDING_PAYMENT`, chưa tới `holdExpiresAt`.
2. Kiểm tra VND và số tiền nguyên dương; payment snapshot phải khớp giá/currency/deadline booking.
3. Tạo payment `PENDING` nếu chưa có; một booking tối đa một payment theo ràng buộc DB. Các lần thử thanh toán nằm trong `attempts`.
4. Tạo attempt `PREPARED`, invoice và form ký sẵn. Đây chưa phải lệnh gọi thu tiền tại SePay.
5. Chuyển booking/slots từ `HELD` sang `PENDING_PAYMENT` trong cùng transaction. Không gia hạn hold.
6. Success `201`, `data: PaymentCheckoutResponse`.

Idempotency/retry:

- Cùng key/payload và attempt còn eligible: trả form đã lưu, cùng invoice; vẫn kiểm tra trạng thái và deadline hiện tại.
- Cùng key nhưng thay `paymentMethod`: `409 PAYMENT_IDEMPOTENCY_KEY_REUSED`.
- Đổi key khi còn attempt `PREPARED`/`PENDING`: `409 PAYMENT_ATTEMPT_IN_PROGRESS`.
- Attempt `UNKNOWN`: `409 PAYMENT_OUTCOME_UNKNOWN`; không tạo invoice khác để né trạng thái này.
- Chỉ cho tạo attempt mới khi attempt trước đã `FAILED`/`CANCELLED` và có `providerOrderId`, `providerOrderStatus` xác thực. Luồng BE hiện chưa có query/cancel hoàn chỉnh để xử lý đầy đủ nhánh này.
- Key không phải mã toàn cục dùng thay bookingId: replay bền vững được tìm trong payment/booking tương ứng. FE nên tạo key riêng cho từng thao tác.

### GET `/bookings/{bookingId}/payments`

CUSTOMER/PROVIDER/ADMIN theo phạm vi booking. Success `200`, `data: PaymentResponse[]`, hiện có 0 hoặc 1 phần tử. Booking hợp lệ nhưng chưa có payment trả `[]`. Không tồn tại/không được xem booking trả `404 BOOKING_NOT_FOUND`.

Read-only; không gọi SePay, không ký form hoặc thay đổi trạng thái. Thích hợp khôi phục trang chi tiết booking sau reload/mất response tạo payment.

### GET `/payments`

CUSTOMER/PROVIDER/ADMIN theo phạm vi. Success `200`, `data: PageResponse<PaymentResponse>`.

| Query                     | Kiểu/ý nghĩa                                   | Mặc định  |
| ------------------------- | ---------------------------------------------- | --------- |
| `bookingId`, `customerId` | UUID, lọc chính xác trong phạm vi quyền        | Không lọc |
| `status`                  | `PENDING`, `SUCCEEDED`, `EXPIRED`, `CANCELLED` | Không lọc |
| `from`                    | ISO instant, `payment.createdAt >= from`       | Không lọc |
| `to`                      | ISO instant, `payment.createdAt < to`          | Không lọc |
| `page`, `size`            | >= 0; 1–100                                    | 0; 20     |

`from > to` trả `400 INVALID_PAYMENT_DATE_RANGE`; bằng nhau được chấp nhận nhưng khoảng rỗng. Sắp xếp `createdAt DESC, id DESC`. `customerId` không mở rộng quyền. Sai phân trang bị validation/controller hoặc `INVALID_PAYMENT_PAGINATION` tại service.

### GET `/payments/{id}`

CUSTOMER/PROVIDER/ADMIN theo phạm vi. Success `200`, `data: PaymentResponse`; không tồn tại/ngoài phạm vi trả `404 PAYMENT_NOT_FOUND`. Đọc trạng thái DB, không query gateway. Dùng cho trang kết quả/polling do FE chủ động triển khai.

### POST `/payments/{id}/checkout`

Chỉ CUSTOMER sở hữu booking. Không request body; không cần `Idempotency-Key`.

Success `200`, `data: PaymentCheckoutResponse` chứa form cũ. Yêu cầu booking còn chờ thanh toán, booking/payment/attempt chưa hết hạn, payment còn `PENDING`, snapshot khớp, active attempt là `PREPARED` hoặc `PENDING`. `UNKNOWN` bị chặn.

Không tạo attempt/invoice mới, không ký lại, không gọi SePay và không gia hạn. Sau khi nhận form, FE phải submit lại form tới gateway.

### PaymentCheckoutResponse

```json
{
  "paymentId": "<uuid>",
  "attemptId": "<uuid>",
  "status": "PENDING",
  "amount": 200000,
  "currency": "VND",
  "expiresAt": "2026-11-05T03:10:00Z",
  "checkout": {
    "action": "https://pay-sandbox.sepay.vn/v1/checkout/init",
    "method": "POST",
    "fields": [
      { "name": "order_amount", "value": "200000" },
      { "name": "merchant", "value": "<merchant>" },
      { "name": "signature", "value": "<signed-value>" }
    ]
  }
}
```

Ví dụ đã rút gọn fields. Form đầy đủ theo code: `order_amount`, `merchant`, `currency`, `operation`, `order_description`, `order_invoice_number`, `customer_id`, `payment_method` nếu có, `success_url`, `error_url`, `cancel_url`, `signature`.

FE dựng HTML form với hidden inputs theo mảng `fields`, giữ nguyên tên/giá trị/thứ tự và submit bằng navigation của browser theo `action`/`method`. Không dùng `fetch` POST JSON sang gateway và không tự tính chữ ký. Production action hiện được BE chọn là `https://pay.sepay.vn/v1/checkout/init`.

BE thêm/thay query `paymentId` trên cả ba return URL cấu hình. FE dùng ID này để đọc lại payment, không suy luận kết quả tài chính từ URL success/error/cancel.

### PaymentResponse và các object con

```text
PaymentResponse
  id, bookingId: UUID
  amount: number; currency: string
  status: PENDING | SUCCEEDED | EXPIRED | CANCELLED
  expiresAt: instant
  settledTransactionId: UUID | null; settledAt: instant | null
  canResumeCheckout: boolean
  version: integer; createdAt, updatedAt: instant
  attempts: PaymentAttemptResponse[]
  transactions: PaymentTransactionResponse[]
  refunds: PaymentRefundSummaryResponse[]

PaymentAttemptResponse
  id, attemptNumber, provider (SEPAY), invoiceNumber
  providerOrderId, providerOrderStatus, paymentMethod (có thể null)
  amount, currency, status, expiresAt
  lastReconciledAt, nextReconcileAt (có thể null), version, createdAt
  status = PREPARED | PENDING | UNKNOWN | SUCCEEDED | FAILED | CANCELLED | EXPIRED

PaymentTransactionResponse
  id, paymentId, paymentAttemptId, provider
  providerTransactionId, providerTransactionReference
  transactionType, providerStatus, paymentMethod
  amount, currency, occurredAt, receivedAt
  resolutionStatus = PENDING | APPLIED | REVIEW_REQUIRED | RESOLVED
  resolutionReason, resolvedBy, resolvedAt, version
  Một số field tham chiếu/thời gian/xử lý có thể null.

PaymentRefundSummaryResponse
  id, paymentTransactionId, amount, currency, status, completedAt, createdAt
  status = REQUESTED | PROCESSING | COMPLETED | REJECTED | CANCELLED
```

Attempts sắp theo attemptNumber giảm dần; transactions theo receivedAt/id giảm dần; refunds theo createdAt/id giảm dần. Các API đọc payment hiện đều trả cấu trúc lồng nhau này, kể cả list.

`canResumeCheckout` được tính tại thời điểm đọc từ trạng thái/deadline booking, payment và attempt. Nó không phải permission flag: provider/admin cũng có thể nhận `true` nhưng không được POST checkout. FE cần kết hợp quyền CUSTOMER/sở hữu; POST checkout vẫn kiểm tra lại tất cả điều kiện và snapshot. General payment response không chứa signed checkout fields hay refund adminNote/evidence.

Nguồn: [BookingPaymentController](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/controller/BookingPaymentController.java), [PaymentController](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/controller/PaymentController.java), [CreatePaymentRequest](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/dto/request/CreatePaymentRequest.java), [PaymentCreationTransaction](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentCreationTransaction.java), [PaymentCheckoutSupport](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentCheckoutSupport.java), [PaymentQueryService](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentQueryService.java), [SePayCheckoutFactory](../../sports-booking-be/src/main/java/dev/booking/sports/payment/infrastructure/sepay/SePayCheckoutFactory.java).

## 8. IPN và xác nhận booking

### POST `/payments/sepay/ipn`

Endpoint SePay gọi BE; FE không gọi và không giữ secret. Không cần JWT; header `X-Secret-Key` được so sánh với `SEPAY_SECRET_KEY`. Content type JSON.

Các field bắt buộc của payload gateway:

| Nhóm          | Field                                                                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root          | `timestamp` số nguyên dương; `notification_type` không trắng, max 100; `order`; `transaction`                                                                                                      |
| `order`       | `id`, `order_id` không trắng, max 150; `order_status` max 100; `order_currency` đúng 3 ký tự; `order_amount` > 0; `order_invoice_number` max 100                                                   |
| `transaction` | `id` max 150; `transaction_type` max 50; `transaction_status` max 100; `transaction_amount` > 0; `transaction_currency` đúng 3 ký tự; các chuỗi bắt buộc đều không trắng                           |
| Tùy chọn      | `transaction_id` max 150, `payment_method` max 50, `transaction_date`, `customer: { id, customer_id }`; order description/custom_data/user_agent/ip_address và các thông tin thẻ/xác thực theo DTO |

`transaction.id` là định danh giao dịch gateway để deduplicate; `transaction.transaction_id` là reference riêng. JSON có thể có field ngoài DTO, payload đầy đủ được giữ trong inbox.

- Thành công `200` với JSON trần `{ "success": true }`, không có ApiResponse envelope. ACK sau transaction tiếp nhận hoàn tất.
- Sai/thiếu secret: `401 SEPAY_IPN_UNAUTHORIZED`; thiếu secret cấu hình: `503 SEPAY_GATEWAY_NOT_CONFIGURED`; JSON/DTO sai: `400 SEPAY_IPN_INVALID`.
- Duplicate cùng nội dung được ACK; nội dung tài chính xung đột được giữ để review. Notification lạ cũng được giữ review, không xác nhận booking.
- `ORDER_PAID`/`TRANSACTION_VOID` hợp lệ được đưa vào inbox để worker xử lý; ACK không có nghĩa đã xác nhận booking.

Worker chỉ settle thông báo có `ORDER_PAID`, order `CAPTURED`, transaction type `PAYMENT`, status `APPROVED`, sau khi kiểm tra invoice/order, amount, currency, paymentMethod/customer khi có, snapshot và thời hạn.

Khi đủ điều kiện, trong cùng transaction:

1. Attempt ghi nhận `SUCCEEDED`.
2. Booking và slots chuyển `CONFIRMED`.
3. Payment chuyển `SUCCEEDED`, ghi `settledTransactionId`, `settledAt`.
4. Transaction thành `APPLIED`; inbox được đánh dấu processed; ghi outbox events.

Sai lệch/không thể cấp sân chuyển sang review với reason như `AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`, `LATE_PAYMENT`, `PAYMENT_TIME_UNKNOWN`, `ON_TIME_PAYMENT_UNFULFILLABLE`, `EXTRA_PAYMENT`. Attempt có thể đã `SUCCEEDED` trong khi payment vẫn `PENDING` và transaction `REVIEW_REQUIRED`. Vì vậy FE phải lấy payment/booking làm kết quả nghiệp vụ, không chỉ nhìn attempt hoặc sự tồn tại transaction.

`TRANSACTION_VOID` không tự hoàn tiền hoặc đảo booking. Worker yêu cầu review; attempt đang active có thể chuyển `UNKNOWN` để chặn checkout tiếp.

Nguồn: [SePayIpnController](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/controller/SePayIpnController.java), [SePayIpnRequest](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/dto/request/SePayIpnRequest.java), [SePayIpnService](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/SePayIpnService.java), [PaymentInboxProcessor](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentInboxProcessor.java).

## 9. Luồng hoạt động end-to-end

```mermaid
sequenceDiagram
    actor U as Khách hàng
    participant F as FE
    participant B as BE
    participant S as SePay
    participant W as Inbox worker BE
    U->>F: Chọn sân, ngày, các slot
    F->>B: GET /courts/{id}/schedule?date=...
    B-->>F: Slot cấu hình và giá, chưa kiểm tra occupancy
    F->>B: POST /bookings + Idempotency-Key A
    B-->>F: 201 Booking HELD + holdExpiresAt + totalAmount
    F->>B: POST /bookings/{id}/payments + key B + {}
    B-->>F: 201 Payment PENDING + form; booking PENDING_PAYMENT
    F->>S: Browser submit form POST với fields ký sẵn
    U->>S: Thực hiện thanh toán
    par Thông báo server
        S->>B: POST /payments/sepay/ipn + X-Secret-Key
        B-->>S: 200 success sau lưu inbox
        W->>B: Xử lý inbox, kiểm tra giao dịch
        Note over W,B: Hợp lệ: Payment SUCCEEDED, Booking CONFIRMED
    and Redirect browser
        S-->>F: Return URL?paymentId=...
        F->>B: GET /payments/{id}
        B-->>F: Trạng thái DB hiện tại
        F->>B: GET /bookings/{bookingId}
        B-->>F: Trạng thái booking
    end
    Note over F,B: Redirect có thể đến trước IPN; FE cần trạng thái đang xác minh
```

### Quyết định UI tại từng bước

| Dữ liệu đọc được                                           | Hành động/hiển thị FE đề xuất                                     |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| Booking HELD, chưa hết hạn, chưa có payment                | Hiển thị giá/deadline; cho bắt đầu thanh toán                     |
| Payment PENDING, booking còn chờ, `canResumeCheckout=true` | Cho customer tiếp tục bằng POST checkout; không tạo invoice mới   |
| Về trang success nhưng payment còn PENDING                 | Hiển thị đang xác minh; đọc lại payment và booking                |
| Payment SUCCEEDED và booking CONFIRMED                     | Hiển thị thanh toán thành công và mã đặt sân                      |
| Payment SUCCEEDED nhưng booking đã CANCELLED sau đó        | Hiển thị đã thu tiền và booking đã hủy; không tự ghi đã hoàn tiền |
| Attempt UNKNOWN hoặc transaction REVIEW_REQUIRED           | Hiển thị cần kiểm tra; không tự tạo lần thanh toán khác           |
| Booking CANCELLED/EXPIRED hoặc đã qua deadline             | Chặn bắt đầu/resume checkout, tải lại trạng thái                  |
| Redirect error/cancel                                      | Đọc lại BE; không tự hủy booking/payment từ tên URL               |

Polling là cách tích hợp FE đề xuất, chưa có contract interval từ BE. Có thể đọc lại mỗi 2–3 giây trong một khoảng hữu hạn khi trang kết quả đang mở; dừng khi có kết quả nghiệp vụ rõ, đổi tài khoản hoặc rời trang. Nếu vẫn chưa rõ sau khoảng chờ, giữ thông báo cần xác minh và cho tải lại; không polling vô hạn chỉ vì payment còn PENDING. Chưa thấy SSE/WebSocket booking/payment.

### Khôi phục sau reload hoặc mất response

1. Đã biết bookingId: GET booking và GET payments theo booking.
2. Có payment, còn được resume: POST `/payments/{id}/checkout` lấy form cũ.
3. Chưa có payment và booking còn hợp lệ: tạo payment với key của thao tác.
4. Timeout khi tạo booking/payment: giữ cùng key/payload để retry; không mặc định request đã thất bại ở BE.
5. Cùng key tạo booking trả booking cũ đã EXPIRED/CANCELLED: muốn đặt lại phải tạo thao tác mới với key mới và kiểm tra slot lại.

### Nhánh hủy và hết hạn

```mermaid
stateDiagram-v2
    [*] --> HELD: POST bookings
    HELD --> PENDING_PAYMENT: Tạo checkout
    HELD --> CANCELLED: POST cancellations
    HELD --> EXPIRED: Worker hết hạn
    PENDING_PAYMENT --> CONFIRMED: IPN hợp lệ được settle
    PENDING_PAYMENT --> CANCELLED: POST cancellations
    PENDING_PAYMENT --> EXPIRED: Worker sau hạn và grace
    CONFIRMED --> CANCELLED: POST cancellations
```

`COMPLETED` tồn tại trong enum/domain nhưng chưa thấy HTTP endpoint hoặc worker gọi `booking.complete()` trong source hiện tại. Đây không phải bước FE có thể chủ động thực hiện.

- Booking HELD được worker expire khi qua holdExpiresAt. Worker mặc định kiểm tra mỗi 15 giây, batch 25 nên trạng thái lưu có thể cập nhật trễ.
- Booking PENDING_PAYMENT được giữ thêm settlement grace mặc định 2 phút để nhận/xử lý IPN đã thanh toán đúng hạn.
- Grace không cho khách trả tiền thêm 2 phút: create/resume checkout vẫn dừng tại deadline gốc. paidAt phải nhỏ hơn deadline; xử lý phải diễn ra trước deadline + grace và sân vẫn được giữ.
- paidAt lấy từ `transaction_date` định dạng `yyyy-MM-dd HH:mm:ss`, timezone mặc định `Asia/Ho_Chi_Minh`. Nếu thiếu ngày thanh toán, IPN nhận trước deadline có thể dùng receivedAt; nhận sau deadline phải review. Ngày sai định dạng được giữ review.
- Hủy/expire booking hiện không gọi `Payment.cancel()`/`Payment.expire()`; các method này có trong domain nhưng chưa thấy caller trong luồng production được rà soát. Do đó không dựa riêng vào `payment.status=PENDING` để cho phép thanh toán hoặc tiếp tục polling mãi.

Nguồn: [BookingExpiryService](../../sports-booking-be/src/main/java/dev/booking/sports/booking/application/BookingExpiryService.java), [BookingRepository](../../sports-booking-be/src/main/java/dev/booking/sports/booking/domain/repository/BookingRepository.java), [PaymentInboxProcessor](../../sports-booking-be/src/main/java/dev/booking/sports/payment/application/PaymentInboxProcessor.java), [Booking domain](../../sports-booking-be/src/main/java/dev/booking/sports/booking/domain/model/Booking.java), [Payment domain](../../sports-booking-be/src/main/java/dev/booking/sports/payment/domain/model/Payment.java).

## 10. Lỗi payment cần phân nhánh trên FE

| HTTP/code                                                       | Ý nghĩa                                   | Hướng xử lý FE                                        |
| --------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------- |
| 404 `BOOKING_NOT_FOUND` / `PAYMENT_NOT_FOUND`                   | Không có hoặc không được truy cập         | Trang không tìm thấy/phạm vi không hợp lệ             |
| 409 `PAYMENT_BOOKING_NOT_PAYABLE`                               | Booking không còn HELD/PENDING_PAYMENT    | Tải lại booking và bỏ nút thanh toán                  |
| 409 `PAYMENT_EXPIRED`                                           | Qua deadline                              | Chặn checkout; tải lại booking, cho đặt lại nếu cần   |
| 409 `PAYMENT_ALREADY_SUCCEEDED`                                 | Đã thanh toán                             | Đọc lại payment/booking, không tạo thêm               |
| 409 `PAYMENT_BOOKING_CHANGED`                                   | Snapshot giá/currency/deadline không khớp | Đọc lại dữ liệu, không tự sửa form                    |
| 409 `PAYMENT_CHECKOUT_NOT_ALLOWED`                              | Payment/attempt không eligible            | Đọc lại trạng thái, không tạo key mới tùy tiện        |
| 409 `PAYMENT_ATTEMPT_IN_PROGRESS`                               | Còn attempt active khác key               | Đọc payment theo booking và dùng resume nếu được      |
| 409 `PAYMENT_OUTCOME_UNKNOWN`                                   | Cần xác minh kết quả gateway              | Chặn trả lại tiền lần nữa; hiển thị cần kiểm tra      |
| 409 `PAYMENT_IDEMPOTENCY_REQUEST_IN_PROGRESS`                   | Cùng key đang xử lý                       | Retry có kiểm soát với cùng key                       |
| 409 `PAYMENT_IDEMPOTENCY_KEY_REUSED`                            | Key gắn với payload khác                  | Sửa quản lý key/payload                               |
| 400 `VALIDATION_FAILED` / `PAYMENT_METHOD_NOT_SUPPORTED`        | Phương thức không hỗ trợ                  | Chỉ dùng phương thức contract hiện tại                |
| 400 `PAYMENT_CURRENCY_NOT_SUPPORTED` / `PAYMENT_AMOUNT_INVALID` | Snapshot không đáp ứng thanh toán         | Thông báo không thể khởi tạo; FE không tự đổi số tiền |
| 503 `SEPAY_GATEWAY_NOT_CONFIGURED`                              | Chưa bật hoặc thiếu cấu hình gateway      | Thông báo thanh toán chưa khả dụng                    |

Danh mục error enum còn nhiều mã cho các luồng tương lai. Việc có mã trong enum không chứng minh endpoint/nhánh đó đã được triển khai.

## 11. Reconciliation/refund: chỉ là contract khai báo

Tất cả endpoint trong phần này yêu cầu ADMIN. Các handler hiện `return null`: annotation success status/DTO chỉ là dự kiến, response rỗng không chứng minh thao tác đã chạy. Không nối UI vận hành thật vào các endpoint này trước khi hoàn thiện BE.

| Method/path                                | Input đã khai báo                                                                     | Response data dự kiến                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------- |
| POST `/payments/{id}/reconciliation`       | Không body                                                                            | `PaymentReconciliationResponse`, HTTP 202     |
| POST `/payments/refunds`                   | Header Idempotency-Key; CreateRefundRequest                                           | `PaymentRefundResponse`, HTTP 201             |
| GET `/payments/refunds`                    | `paymentId?`, `paymentTransactionId?`, `status?`, `from?`, `to?`, `page=0`, `size=20` | PageResponse<PaymentRefundResponse>, HTTP 200 |
| GET `/payments/refunds/{id}`               | UUID id                                                                               | PaymentRefundResponse, HTTP 200               |
| POST `/payments/refunds/{id}/processing`   | RefundVersionRequest                                                                  | PaymentRefundResponse, HTTP 200               |
| POST `/payments/refunds/{id}/completion`   | Header Idempotency-Key; CompleteRefundRequest                                         | PaymentRefundResponse, HTTP 200               |
| POST `/payments/refunds/{id}/rejection`    | RefundDecisionRequest                                                                 | PaymentRefundResponse, HTTP 200               |
| POST `/payments/refunds/{id}/cancellation` | RefundDecisionRequest                                                                 | PaymentRefundResponse, HTTP 200               |

Request DTO:

```text
CreateRefundRequest
  paymentId, paymentTransactionId: UUID bắt buộc
  amount: bắt buộc, >= 1, tối đa 13 chữ số phần nguyên, không phần thập phân
  reason: không trắng, tối đa 1000 ký tự

RefundVersionRequest
  version: integer bắt buộc, >= 0

CompleteRefundRequest
  version: integer bắt buộc, >= 0
  refundReference: không trắng, tối đa 255 ký tự
  evidenceAssetId: UUID tùy chọn
  adminNote: tùy chọn, tối đa 2000 ký tự

RefundDecisionRequest
  version: integer bắt buộc, >= 0
  reason: không trắng, tối đa 1000 ký tự
```

Refund list dùng ISO instants và size 1–100 theo annotation; validation nghiệp vụ khoảng ngày, ngân sách hoàn tiền, evidence, idempotency/version chưa được nối vào handler.

`PaymentReconciliationResponse`: `paymentId`, `attemptId`, `requestedAt`.

`PaymentRefundResponse`: `id`, `paymentId`, `paymentTransactionId`, `amount`, `currency`, `status`, `reason`, `requestedBy`, `processedBy`, `processingStartedAt`, `completedAt`, `refundReference`, `evidenceAssetId`, `adminNote`, `version`, `createdAt`, `updatedAt`.

Domain refund mô tả hướng luồng `REQUESTED → PROCESSING → COMPLETED`, hoặc `REQUESTED → REJECTED/CANCELLED`. Completion ghi nhận một khoản hoàn thủ công và reference chuyển khoản; chưa phải lệnh payout tự động. Chưa thể chạy luồng này qua HTTP. Cũng chưa có endpoint customer yêu cầu hoàn tiền.

Nguồn: [PaymentController](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/controller/PaymentController.java), [PaymentRefundController](../../sports-booking-be/src/main/java/dev/booking/sports/payment/api/controller/PaymentRefundController.java), [PaymentRefund domain](../../sports-booking-be/src/main/java/dev/booking/sports/payment/domain/model/PaymentRefund.java).

## 12. Cấu hình và điểm cần thống nhất trước khi triển khai FE

1. `SEPAY_ENABLED` mặc định false. Cần merchant ID, secret, environment và ba return URL hợp lệ để tạo checkout. Các URL nên trỏ vào trang kết quả FE, truy cập được trong môi trường chạy gateway. Không đưa merchant secret vào VITE env.
2. Trang kết quả phải khôi phục session đăng nhập trước khi đọc payment, nhận `paymentId` từ URL; nếu cần login, giữ đường dẫn quay lại.
3. FE đã có chọn slot, tạo hold/đếm ngược, chi tiết/lịch sử/hủy booking, tạo/resume/submit checkout SePay, trang kết quả/polling, lịch sử/chi tiết payment riêng và danh sách quản lý booking/payment cho provider/admin theo scope.
4. `canResumeCheckout` không thay thế kiểm tra role, ownership và kiểm tra cuối tại POST checkout.
5. Chưa có read API occupancy phục vụ lịch trống chính xác. Không gắn nhãn “còn trống” chỉ dựa schedule/search; cần BE bổ sung nếu sản phẩm yêu cầu hiển thị slot đã giữ/đặt.
6. Hủy booking đã xác nhận không tự refund; cần nội dung UI thể hiện đúng tiền đã thu và quy trình xử lý tiếp theo.
7. Booking/payment deadline là nguồn quyết định. Trạng thái DB có thể chậm do worker; payment PENDING có thể tồn tại cùng booking EXPIRED/CANCELLED.
8. Attempt SUCCEEDED không tương đương booking CONFIRMED; transaction review phải được trình bày riêng với kết quả cấp sân.
9. Tài liệu `booking-api.md` còn nói payment/confirmation chưa triển khai, nhưng code IPN đã có. `payment-api.md` còn ghi CARD và có mô tả implementation khác source hiện tại ở một số chi tiết; dùng code làm baseline, xác nhận lại khi BE thay đổi.
10. Reconciliation/refund và chuyển COMPLETED chưa sẵn sàng cho UI thao tác. Chưa coi các nhánh này là một phần của luồng FE có thể hoàn tất hiện nay.

Thứ tự tích hợp đề xuất: lịch sân → tạo hold/chi tiết booking → tạo và submit checkout → trang kết quả + đọc lại trạng thái → khôi phục/resume → lịch sử/hủy → quản lý provider/admin. Hoàn tiền/đối soát chờ BE hoàn thiện.
