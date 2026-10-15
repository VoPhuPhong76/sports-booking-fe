import { ArrowRight, ArrowUpRight, Clock3, MapPin, Search, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useState, type FormEvent } from 'react'
import { useSports } from '@/features/courts/queries'

export function Component() {
  const [keyword, setKeyword] = useState('')
  const navigate = useNavigate()
  const sports = useSports()
  function search(event: FormEvent) {
    event.preventDefault()
    navigate('/courts' + (keyword.trim() ? '?keyword=' + encodeURIComponent(keyword.trim()) : ''))
  }
  return (
    <>
      <section className="container home-hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="status-dot" />
            CHO NHỮNG NGÀY MUỐN VẬN ĐỘNG
          </div>
          <h1>
            Tìm sân đúng ý.
            <br />
            Sẵn sàng <em>vào trận.</em>
          </h1>
          <p className="hero-description">
            Một buổi cầu lông sau giờ làm, một trận bóng cuối tuần.
            <br className="desktop-break" /> Khám phá sân phù hợp cho cuộc hẹn tiếp theo.
          </p>
          <form className="hero-search" onSubmit={search} role="search">
            <Search size={20} aria-hidden="true" />
            <label className="sr-only" htmlFor="home-search">
              Tên sân hoặc khu vực
            </label>
            <input
              id="home-search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tên sân hoặc khu vực bạn muốn chơi"
            />
            <button className="button button-primary" type="submit">
              Tìm sân
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <div className="hero-hint">
            <MapPin size={14} aria-hidden="true" />
            Bắt đầu bằng tên sân, thành phố hoặc môn thể thao
          </div>
        </div>
        <div className="hero-visual" aria-label="Minh họa sân thể thao">
          <div className="visual-topline">
            <span>SÂN VIỆT / PLAY EVERY DAY</span>
            <Sun size={21} aria-hidden="true" />
          </div>
          <div className="illustrated-court">
            <div className="court-lines">
              <span />
            </div>
            <div className="ball" />
          </div>
          <div className="visual-caption">
            <span>
              ĐỂ MỖI CUỘC HẸN
              <br />
              <strong>đều có một sân chơi.</strong>
            </span>
            <span className="visual-arrow">
              <ArrowUpRight size={26} aria-hidden="true" />
            </span>
          </div>
          <div className="floating-note">
            <Clock3 size={17} aria-hidden="true" />
            <span>Chọn sân. Xem lịch. Vào trận.</span>
          </div>
        </div>
      </section>
      <section className="container sports-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CHỌN MÔN CỦA BẠN</p>
            <h2>Hôm nay, mình chơi gì?</h2>
          </div>
          <Link to="/courts" className="text-link">
            Khám phá tất cả
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="sport-grid">
          {(sports.data || []).map((sport) => (
            <Link className="sport-choice" to={'/courts?sportId=' + sport.id} key={sport.id}>
              <div
                className={
                  'sport-symbol ' +
                  (sport.code === 'FOOTBALL' ? 'football-symbol' : 'badminton-symbol')
                }
                aria-hidden="true"
              >
                {sport.code === 'FOOTBALL' ? '⚽' : '↗'}
              </div>
              <div>
                <h3>{sport.name}</h3>
                <p>{sport.description || 'Tìm sân phù hợp với bạn'}</p>
              </div>
              <ArrowUpRight size={21} aria-hidden="true" />
            </Link>
          ))}
          {sports.isPending && (
            <div className="sports-message" role="status">
              Đang tải các môn thể thao…
            </div>
          )}
          {sports.isError && (
            <div className="sports-message">
              <p>Danh sách môn thể thao tạm thời chưa tải được.</p>
              <button
                className="text-link"
                onClick={() => {
                  void sports.refetch()
                }}
              >
                Thử lại
              </button>
            </div>
          )}
          {sports.isSuccess && sports.data.length === 0 && (
            <p className="sports-message">Chưa có môn thể thao được cập nhật.</p>
          )}
        </div>
      </section>
      <section className="container intro-strip">
        <span className="strip-index">01 / 02 / 03</span>
        <p>
          <strong>Một cuộc hẹn, ba bước đơn giản.</strong>
          <br />
          Khám phá sân · Xem thông tin và lịch · Hẹn nhau vào trận
        </p>
        <Link to="/courts" className="button button-secondary">
          Bắt đầu khám phá
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </>
  )
}
