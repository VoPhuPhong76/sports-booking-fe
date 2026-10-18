import { Link } from 'react-router'

export function Component() {
  return (
    <div className="container status-page">
      <span className="status-number">404</span>
      <h1>Trang này chưa có trên sân.</h1>
      <p>Đường dẫn có thể đã thay đổi. Cùng quay lại khám phá sân nhé.</p>
      <Link className="button button-primary" to="/courts">
        Khám phá sân
      </Link>
    </div>
  )
}
