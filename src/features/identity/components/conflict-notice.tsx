import { Button } from '@/shared/components/button'
export function ConflictNotice({ onReload, busy }: { onReload: () => void; busy?: boolean }) {
  return (
    <section role="alert" className="identity-notice">
      <p>
        Dữ liệu đã được người khác cập nhật. Tải lại thông tin trước khi sửa tiếp; các thay đổi chưa
        lưu cần nhập lại.
      </p>
      <Button variant="secondary" onClick={onReload} busy={busy}>
        Tải lại thông tin
      </Button>
    </section>
  )
}
