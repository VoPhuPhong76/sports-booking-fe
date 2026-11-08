# Rà soát thiết kế frontend — 07/11/2026

Phạm vi: auth, HTTP client, router, cache/query/mutation, đặt sân, thanh toán, upload ảnh, trang quản lý, các component dùng chung, CSS và CI. Đối chiếu thêm mã refresh/logout của backend, chỉ đọc. Đây là các vấn đề xác định được trong lần rà soát này, không phải cam kết không còn lỗi khác. Báo cáo gốc ghi nhận trước khi sửa. Kết quả khắc phục ở docs/auth-and-design-fixes.md.

P1: cần ưu tiên vì ảnh hưởng phiên, chủ thể thực hiện thao tác hoặc luồng thanh toán. P2: lỗi chức năng/độ bền cần sửa tiếp. P3: tính nhất quán, khả năng bảo trì hoặc trải nghiệm. “Tái hiện” là có kiểm thử riêng; “đọc code” là có đường thực thi cụ thể nhưng chưa mô phỏng trình duyệt cho tình huống đó. Các đề xuất kiến trúc được tách riêng khỏi lỗi đã xác định.

## A. Lỗi và thiếu sót chức năng

### 1. P1 — Có thể gửi mutation bằng tài khoản khác với màn hình đang thao tác [tái hiện]

Nguồn: [require-user.ts:6](D:/a2024START/BE/sports-booking-fe/src/shared/auth/require-user.ts:6), [client.ts:121](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:121).

Tab đang giữ snapshot A; tab khác ghi phiên B vào localStorage nhưng sự kiện storage chưa được xử lý. `withCurrentUser(A)` kiểm tra snapshot A thành công. Ngay sau đó HTTP client gọi `session.sync()` và gửi POST bằng token B. Kiểm tra sau request mới báo SESSION_CHANGED, khi backend có thể đã tạo dữ liệu cho B. Không phải vượt phân quyền backend; đây là thực hiện đúng quyền của sai tài khoản so với ý định người dùng.

Hướng sửa: truyền expected user/session identity xuống HTTP client; đồng bộ và đối chiếu ngay trước lần gửi đầu tiên và trước retry. Không chỉ kiểm tra ở hook trước/sau request. Test xác nhận POST không được gửi khi identity thay đổi.

### 2. P1 — Mất phản hồi refresh sau khi backend đã xoay token vẫn gây logout [tái hiện + đối chiếu BE]

Nguồn: [client.ts:65](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:65), [AuthSessionService.java:64](D:/a2024START/BE/sports-booking-be/src/main/java/dev/booking/sports/identity/application/AuthSessionService.java:64).

Backend đã đổi hash refresh token nhưng phản hồi bị mất, hoặc tab đóng trước khi lưu token mới. FE giữ token cũ; lần tiếp theo gửi lại token đó. BE coi là replay và thu hồi tất cả phiên của người dùng. Web Locks chỉ ngăn các tab gửi đồng thời, không giải quyết kết quả refresh không xác định.

Hướng sửa cần phối hợp BE: giao thức refresh có khả năng phục hồi kết quả đã commit, với idempotency/grace được giới hạn và đánh giá bảo mật. Không đơn giản bỏ kiểm tra replay. Test đã mô phỏng server commit rồi mất phản hồi; request sau dẫn đến anonymous.

### 3. P1 — Ghi storage thất bại khiến token mới bị thay bằng token cũ [tái hiện]

Nguồn: [session.ts:39](D:/a2024START/BE/sports-booking-fe/src/shared/auth/session.ts:39), [session.ts:48](D:/a2024START/BE/sports-booking-fe/src/shared/auth/session.ts:48).

`persist()` đổi `storedValue` trước khi `localStorage.setItem()` thành công, rồi nuốt lỗi. Nếu đọc storage vẫn được nhưng ghi thất bại, lần `sync()` sau đọc giá trị cũ và coi là thay đổi từ tab khác. Token mới trong memory bị ghi đè. Logout có thể bị đảo ngược theo cùng cơ chế: ghi tombstone thất bại rồi đọc lại phiên cũ.

Hướng sửa: tách giá trị đã persist thành công khỏi phiên memory, quản lý trạng thái storage unavailable rõ ràng; không nhập lại bản cũ sau khi lỗi ghi. Kiểm thử cả refresh và logout khi storage từ chối ghi.

### 4. P1 — Một refresh treo có thể chặn khôi phục phiên của mọi tab [đọc code]

Nguồn: [client.ts:89](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:89), [client.ts:136](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:136).

Refresh giữ Web Lock trong suốt `fetch`; client không có deadline, refresh cũng không nhận AbortSignal. Nếu kết nối không hoàn tất, tab đó giữ khóa, các tab khác chờ khóa và màn hình restore kéo dài không có giới hạn do ứng dụng đặt ra. Deadline riêng của payment-result chỉ dừng bên chờ, không hủy refresh chung.

Hướng sửa: deadline riêng cho lấy khóa và request, nhả khóa trên mọi kết thúc. Timeout sau khi gửi refresh phải phối hợp xử lý kết quả không xác định ở mục 2, không tự retry token cũ vô hạn.

### 5. P1 — Checkout có thể kéo người dùng sang SePay sau khi đã bắt đầu rời trang [đọc code]

Nguồn: [booking-checkout.tsx:137](D:/a2024START/BE/sports-booking-fe/src/features/payments/components/booking-checkout.tsx:137).

Checkout chỉ kiểm tra `mounted.current`. Trong lúc một route lazy đang tải, trang đặt sân cũ vẫn mounted. Nếu checkout trả về ở thời điểm này, `submitSePayForm()` vẫn điều hướng toàn trang đến SePay. CourtBookingPanel đã kiểm tra navigation/location key nhưng checkout chưa áp dụng cùng nguyên tắc.

Hướng sửa: ràng buộc quyền redirect theo vị trí/ý định điều hướng hiện tại, vô hiệu hóa khi bắt đầu rời trang; thêm test giữ chậm module route đích và trả checkout muộn.

### 6. P2 — Upload và thao tác ảnh chưa ràng buộc theo phiên tài khoản [đọc code]

Nguồn: [court-images-page.tsx:55](D:/a2024START/BE/sports-booking-fe/src/features/provider/pages/court-images-page.tsx:55), [court-images-page.tsx:74](D:/a2024START/BE/sports-booking-fe/src/features/provider/pages/court-images-page.tsx:74), [image-upload.ts:138](D:/a2024START/BE/sports-booking-fe/src/shared/uploads/image-upload.ts:138).

Uploader chỉ key theo courtId. Chuỗi cấp upload ticket → PUT → complete → attach/cancel không giữ expected user/session. Đổi từ provider A sang B khi upload đang chạy có thể khiến bước sau dùng token B; cleanup cũng DELETE bằng phiên hiện tại. Backend có thể chặn quyền, nhưng thao tác vẫn sai chủ thể và trạng thái lỗi khó phục hồi.

Hướng sửa: key uploader theo userId + courtId, giữ identity của task, kiểm tra tại mỗi API call, hủy task khi phiên đổi; callback cũ không cập nhật UI/cache phiên mới.

### 7. P2 — Restore không thành công có thể khóa luôn màn hình đăng nhập [đọc code]

Nguồn: [client.ts:88](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:88), [login-page.tsx:64](D:/a2024START/BE/sports-booking-fe/src/features/auth/pages/login-page.tsx:64), [session-restore-state.tsx:9](D:/a2024START/BE/sports-booking-fe/src/features/auth/components/session-restore-state.tsx:9).

Không có Web Locks thì refresh luôn thất bại. Tình huống này gồm môi trường HTTP không phải localhost, hoặc trình duyệt không hỗ trợ. Login page thay form bằng restore state; state này chỉ có Thử lại và bỏ mất nguyên nhân lỗi (`error={null}`). Người dùng không có cách xóa phiên lỗi để đăng nhập lại/đổi tài khoản qua UI.

Hướng sửa: hiển thị đúng nguyên nhân, có thao tác chủ động “Đăng nhập lại” xóa phiên và trở về form; xác định rõ baseline trình duyệt/HTTPS hoặc cơ chế phối hợp thay thế an toàn. Không tự xóa phiên khi mất mạng.

### 8. P2 — Checkout có thể tiếp tục trên dữ liệu cũ khi refetch thất bại [đọc code]

Nguồn: [payments/queries.ts:58](D:/a2024START/BE/sports-booking-fe/src/features/payments/queries.ts:58), [booking-checkout.tsx:139](D:/a2024START/BE/sports-booking-fe/src/features/payments/components/booking-checkout.tsx:139).

Sau mutation, code chờ invalidateQueries rồi lấy getQueryData, fallback về props cũ. Refetch lỗi không đồng nghĩa invalidateQueries mặc định reject; cache cũ vẫn có thể tồn tại. Kiểm tra checkout vì vậy có thể dùng booking/payment trước khi bị hủy hoặc thay đổi, dù mục tiêu comment là kiểm tra trạng thái mới nhất.

Hướng sửa: yêu cầu lần đọc xác minh thành công, kiểm tra query error/dataUpdatedAt hoặc fetchQuery với lỗi được truyền lên; giữ operation để thử lại nếu chưa xác minh được. Backend vẫn phải là nơi chặn giao dịch không hợp lệ.

### 9. P2 — Login trả về muộn vẫn điều hướng người dùng [đọc code]

Nguồn: [login-page.tsx:51](D:/a2024START/BE/sports-booking-fe/src/features/auth/pages/login-page.tsx:51).

Bấm đăng nhập, sau đó dùng link về trang chủ trước khi POST hoàn tất. Hàm submit vẫn `navigate(returnPath)` khi nhận kết quả, dù trang login đã unmount. Revision guard bảo vệ thay đổi phiên, không bảo vệ ý định điều hướng.

Hướng sửa: login có thể cập nhật phiên nhưng chỉ chuyển trang nếu người dùng vẫn đang ở màn hình/operation tương ứng.

### 10. P2 — Sổ idempotency giữ chỗ chỉ giữ một lựa chọn cho mỗi sân [đọc code]

Nguồn: [hold-operation.ts:5](D:/a2024START/BE/sports-booking-fe/src/features/bookings/hold-operation.ts:5), [hold-operation.ts:57](D:/a2024START/BE/sports-booking-fe/src/features/bookings/hold-operation.ts:57).

Yêu cầu A chưa rõ kết quả được lưu theo userId + courtId. Rời trang rồi đặt lựa chọn B cùng sân sẽ ghi đè bản A. Quay lại A không còn key cũ để truy vấn lại kết quả, nên sinh key mới. Bảo vệ retry chỉ đúng khi chưa có operation khác ghi đè; nhiều tab cũng không dùng chung sổ này.

Hướng sửa: lưu operation theo fingerprint/operationId và trạng thái, giữ các kết quả chưa xác định đến khi reconcile; giới hạn số lượng/thời gian lưu. Không kết luận FE tạo booking trùng nếu backend đã chặn slot: lỗi chắc chắn là mất khả năng phục hồi operation A.

### 11. P2 — Thay đổi ảnh không invalidate cache chi tiết sân [đọc code]

Nguồn: [court-images-page.tsx:47](D:/a2024START/BE/sports-booking-fe/src/features/provider/pages/court-images-page.tsx:47), [courts/queries.ts:14](D:/a2024START/BE/sports-booking-fe/src/features/courts/queries.ts:14).

Refresh sau attach/delete/cover invalidate owned-images, provider-courts và courts, nhưng bỏ `['court', id]`. Mở chi tiết sân trước, sửa ảnh rồi quay lại trong staleTime có thể vẫn thấy ảnh cũ.

Hướng sửa: dùng court key factory và invalidate cả detail, list, owned views liên quan.

### 12. P2 — CI hiện bị chặn bởi format check [đã chạy]

Nguồn: [.github/workflows/ci.yml:21](D:/a2024START/BE/sports-booking-fe/.github/workflows/ci.yml:21), [package.json](D:/a2024START/BE/sports-booking-fe/package.json).

`npm run check` bắt đầu bằng prettier check; CI chạy check trước E2E. Format check báo 46 file khi có file probe tạm của audit; 45 file còn lại thuộc workspace sẵn có. Đây là lỗi kiểm tra chất lượng hiện tại, không đồng nghĩa 45 lỗi logic. Cần format có kiểm soát và giữ gate hoạt động; không bỏ gate để xanh CI.

## B. Các thiết kế cần cải thiện, chưa coi là lỗi khai thác đã chứng minh

### 13. P2 — Token pair tồn tại lâu dài trong localStorage

Nguồn: [session.ts:39](D:/a2024START/BE/sports-booking-fe/src/shared/auth/session.ts:39).

Bản sửa nhiều tab vừa rồi giải quyết chia sẻ phiên nhưng mở rộng thời gian lưu cả access lẫn refresh token qua lần đóng trình duyệt. JavaScript cùng origin đọc được chúng; không có lựa chọn thời hạn lưu/remember-me. Chưa phát hiện đường XSS trong lần audit này. Nên thiết kế refresh bằng cookie HttpOnly/Secure với BE, access token memory và cơ chế phối hợp tab; cookie cần xem xét CSRF/SameSite/CORS theo luồng thanh toán. Không thể hoàn thiện chỉ bằng đổi FE storage.

### 14. P2 — Contract runtime chưa nhất quán ở dữ liệu nghiệp vụ quan trọng

Nguồn: [client.ts:177](D:/a2024START/BE/sports-booking-fe/src/shared/api/client.ts:177), [payments/api.ts](D:/a2024START/BE/sports-booking-fe/src/features/payments/api.ts), [bookings/api.ts](D:/a2024START/BE/sports-booking-fe/src/features/bookings/api.ts).

Auth/form SePay có Zod, nhưng booking/payment/court/upload chủ yếu cast generic TypeScript. Envelope hợp lệ với `data:null`, thiếu arrays hoặc sai kiểu tiền/thời gian vẫn đi vào cache/UI. Đây là khoảng trống bảo vệ khi contract lệch, chưa chứng minh backend hiện trả dữ liệu sai. Ưu tiên schema ở dữ liệu quyết định checkout, sau đó upload và các list; lỗi contract cần thông báo có kiểm soát.

### 15. P2 — Chính sách cập nhật dữ liệu nhiều tab chưa theo kịp auth nhiều tab

Nguồn: [query-client.ts:9](D:/a2024START/BE/sports-booking-fe/src/app/query-client.ts:9), [bookings/queries.ts](D:/a2024START/BE/sports-booking-fe/src/features/bookings/queries.ts).

Auth đồng bộ qua storage, nhưng mutation đặt/hủy/thanh toán chỉ invalidate QueryClient trong tab hiện tại. Global refetchOnWindowFocus=false; trang booking/payment thường không polling. Tab khác có thể tiếp tục hiển thị dữ liệu cũ đến khi bấm cập nhật hoặc remount. Nên bật refetch khi focus cho dữ liệu giao dịch, hoặc phát sự kiện invalidation theo resource; không cần broadcast toàn bộ dữ liệu nhạy cảm.

### 16. P3 — Điều hướng, title và focus chưa có chính sách chung

Nguồn: [app-layout.tsx](D:/a2024START/BE/sports-booking-fe/src/shared/components/app-layout.tsx), [site-footer.tsx:15](D:/a2024START/BE/sports-booking-fe/src/shared/components/site-footer.tsx:15), [index.html:12](D:/a2024START/BE/sports-booking-fe/index.html:12).

Chỉ footer có chuyển focus/scroll riêng; router không có ScrollRestoration và title theo trang. Điều hướng qua card/header không có hành vi nhất quán với footer. Nên thống nhất title, focus heading/main và scroll restoration, có ngoại lệ cho back/forward và filter. Cần kiểm tra bàn phím/screen reader riêng; kiểm thử viewport hiện tại không chứng minh khả năng truy cập đầy đủ.

### 17. P3 — Font weight khai báo không khớp font asset

Nguồn: [font.css:6](D:/a2024START/BE/sports-booking-fe/src/assets/fonts/be-vietnam-pro/font.css:6), [global.css:92](D:/a2024START/BE/sports-booking-fe/src/styles/global.css:92).

Chỉ có font static 400 và 700, CSS dùng thêm 600/650/750. Trình duyệt phải chọn weight thay thế, nên các mức nhấn không đúng như token thiết kế. Chuẩn hóa về weight thực có, bổ sung asset hoặc dùng variable font. Đây không phải bằng chứng lỗi dấu tiếng Việt.

### 18. P3 — Ranh giới layer và tài liệu kiến trúc đã lệch implementation

Nguồn: [record-filters.ts:1](D:/a2024START/BE/sports-booking-fe/src/shared/utils/record-filters.ts:1), [court-booking-panel.tsx:4](D:/a2024START/BE/sports-booking-fe/src/features/courts/components/court-booking-panel.tsx:4), [architecture.md:35](D:/a2024START/BE/sports-booking-fe/docs/architecture.md:35).

shared/utils import ngược feature/bookings; component feature import router singleton ở app; provider page chứa trực tiếp API/query/mutation. Những điểm này tăng coupling và làm kiểm thử cô lập khó hơn. Tài liệu vẫn mô tả access memory + refresh sessionStorage và scope chưa có booking/payment hoàn chỉnh, trái code hiện tại. Đưa utility ngày độc lập xuống shared, cung cấp abstraction navigation intent, thống nhất hooks/query keys và cập nhật tài liệu theo thiết kế đã quyết định.

## Thứ tự xử lý

1. Chặn gửi request sai identity và sửa storage fallback (1, 3, 6).
2. Chốt giao thức phục hồi refresh với BE, deadline và lối thoát restore (2, 4, 7, 13).
3. Chặn redirect muộn, bắt buộc dữ liệu checkout đủ mới (5, 8, 9).
4. Sổ operation, cache invalidation/freshness và schema contract (10, 11, 14, 15).
5. Gate CI, tài liệu, navigation accessibility và font (12, 16–18).

## Điểm đang làm đúng cần giữ

Mutation không tự retry; booking/payment có idempotency key; cancellation có version; trạng thái thanh toán đọc từ backend thay vì tin success URL; đích form SePay có allowlist; upload không gửi JWT tới R2; dữ liệu booking/payment có query key theo user; đã có role guard và trạng thái loading/error/empty. Không cần viết lại toàn bộ frontend.

## Kiểm chứng

- 67 unit test hiện có đạt; thêm 3 probe riêng, cả 3 tái hiện được lỗi 1–3. Probe khẳng định hành vi lỗi quan sát được, không phải regression test chứng minh lỗi đã được sửa.
- Lint và typecheck đạt trong lần audit.
- Format check thất bại như mục 12.
- Toàn bộ 97 E2E đạt trên Chrome (2 workers, khoảng 1,8 phút); production build đạt.
- E2E dùng API giả lập; chưa kiểm thử giao dịch SePay thật, chưa load test, chưa kiểm thử mọi trình duyệt hoặc đánh giá bảo mật độc lập.
