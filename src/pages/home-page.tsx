import type { FormEvent } from 'react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Link, useNavigate } from 'react-router'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  MapPin,
  Search,
} from 'lucide-react'
import { useSports } from '@/features/courts/queries'
import { assetUrl } from '@/shared/utils/assets'
import { SportPicker } from '@/features/courts/components/sport-picker'
import { CityPicker } from '@/features/courts/components/city-picker'
import { courtSearchParams } from '@/features/courts/search-filters'
import { FinderField } from '@/shared/components/finder-field'
import { Button } from '@/shared/components/button'
import heroPhoto from '@/assets/home/court-hero.webp'
import badmintonPhoto from '@/assets/home/badminton.webp'
import footballPhoto from '@/assets/home/football.webp'
import '@/styles/home.css'

const guides = [
  {
    title: 'Tìm sân phù hợp',
    body: 'Lọc theo môn hoặc thành phố. Xem địa chỉ, tiện ích và nội quy trước khi chọn sân.',
    icon: MapPin,
  },
  {
    title: 'Chọn giờ chơi',
    body: 'Mở lịch của sân để xem khung giờ và mức giá. Đăng nhập để giữ chỗ cho nhóm của bạn.',
    icon: CalendarDays,
  },
  {
    title: 'Theo dõi lịch đặt',
    body: 'Mở “Lịch đặt của tôi” để kiểm tra thời hạn giữ chỗ, thanh toán và xem trạng thái đặt sân.',
    icon: CheckCheck,
  },
]
const sportPhotos: Record<string, string> = { FOOTBALL: footballPhoto, BADMINTON: badmintonPhoto }
const suggestedSports = [
  { code: 'FOOTBALL', name: 'Bóng đá', description: 'Tìm sân bóng đá theo từ khóa' },
  { code: 'BADMINTON', name: 'Cầu lông', description: 'Tìm sân cầu lông theo từ khóa' },
]

export function Component() {
  const navigate = useNavigate()
  const sports = useSports()
  usePageLoading(sports.isLoading)
  const choices = sports.data ?? (sports.isError ? suggestedSports : [])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate({ pathname: '/courts', search: courtSearchParams(event.currentTarget).toString() })
  }

  return (
    <div className="home container">
      <section className="home-banner" aria-labelledby="home-title">
        <img className="banner-photo" src={heroPhoto} fetchPriority="high" alt="" />
        <div className="banner-copy">
          <p className="home-kicker">Nền tảng đặt sân thể thao</p>
          <h1 id="home-title">
            Tìm sân đúng ý.
            <br />
            <span>Sẵn sàng vào trận.</span>
          </h1>
          <p className="banner-intro">
            Từ buổi cầu lông sau giờ làm đến trận bóng cuối tuần, tìm sân và chọn giờ chơi cho cuộc
            hẹn tiếp theo.
          </p>
          <a className="banner-link" href="#cach-dat-san">
            Cách đặt sân <ArrowDownRight size={17} aria-hidden="true" />
          </a>
        </div>
      </section>

      <form onSubmit={search} role="search" aria-label="Tìm sân thể thao" className="home-finder">
        <FinderField id="home-keyword" label="Tên sân hoặc khu vực" icon={MapPin}>
          <input
            type="search"
            id="home-keyword"
            name="keyword"
            placeholder="Nhập tên sân hoặc địa điểm"
          />
        </FinderField>
        <CityPicker id="home-city" />
        <SportPicker
          id="home-sport"
          sports={sports.data}
          allLabel="Tất cả các môn"
          disabled={!sports.data?.length}
        />
        <Button className="finder-submit" type="submit">
          <Search size={18} aria-hidden="true" /> Tìm sân
        </Button>
      </form>

      <section className="home-section" aria-labelledby="home-sports">
        <div className="home-heading">
          <div>
            <p className="home-kicker">Khám phá theo môn</p>
            <h2 id="home-sports" tabIndex={-1}>
              Hôm nay, mình chơi gì?
            </h2>
          </div>
          <Link to="/courts" className="home-all">
            Xem tất cả sân <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {sports.isPending && (
          <p className="home-status" role="status">
            Đang tải các môn thể thao…
          </p>
        )}
        {sports.isError && (
          <div className="home-status" role="status">
            Chưa tải được danh sách môn. Bạn vẫn có thể tìm theo từ khóa.{' '}
            <button type="button" onClick={() => void sports.refetch()}>
              Thử lại
            </button>
          </div>
        )}
        {sports.isSuccess && !choices.length && (
          <p className="home-status">Chưa có môn thể thao được cập nhật.</p>
        )}
        <div className="home-sports-grid">
          {choices.map((sport) => {
            const params = new URLSearchParams(
              'id' in sport ? { sportId: sport.id } : { keyword: sport.name },
            )
            const photo =
              'imageUrl' in sport && sport.imageUrl
                ? assetUrl(sport.imageUrl)
                : sportPhotos[sport.code]
            return (
              <Link
                key={'id' in sport ? sport.id : sport.code}
                className="home-sport-card"
                to={'/courts?' + params}
              >
                {photo && <img src={photo} loading="lazy" alt="" />}
                <div className="sport-card-copy">
                  <h3>{sport.name}</h3>
                  <p>{sport.description || 'Khám phá sân theo môn'}</p>
                </div>
                <span className="sport-card-arrow">
                  <ArrowUpRight size={19} aria-hidden="true" />
                </span>
              </Link>
            )
          })}
        </div>
      </section>
      <section className="home-guide" id="cach-dat-san" tabIndex={-1} aria-labelledby="guide-title">
        <p className="home-kicker">Hướng dẫn đặt sân</p>
        <h2 id="guide-title">Từ chọn sân đến vào trận</h2>
        <ol className="guide-steps">
          {guides.map(({ title, body, icon: Icon }, index) => (
            <li key={title}>
              <div className="guide-step-icon">
                <Icon size={21} aria-hidden="true" />
              </div>
              <p className="step-label">Bước {index + 1}</p>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
