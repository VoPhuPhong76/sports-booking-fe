import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { apiRequest } from '@/shared/api/client'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ErrorState, LoadingState } from '@/shared/components/page-state'
import { useSports } from '@/features/courts/queries'

export function Component() {
  const { user } = useAuth()
  const sports = useSports()
  const navigate = useNavigate()
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: (form: FormData) =>
      apiRequest('/courts', {
        method: 'POST',
        expectedUserId: user?.id,
        json: {
          sportId: form.get('sportId'),
          name: String(form.get('name') ?? '').trim(),
          address: String(form.get('address') ?? '').trim(),
          city: String(form.get('city') ?? '').trim(),
        },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['provider-courts'] })
      await navigate('/provider')
    },
    onError: () => {
      void sports.refetch()
    },
  })

  return (
    <div className="container page-container">
      <Link to="/provider">← Sân của tôi</Link>
      <div className="page-heading">
        <h1>Tạo sân</h1>
      </div>
      {sports.isPending && <LoadingState label="Đang tải môn thể thao…" />}
      {sports.isError && <ErrorState error={sports.error} onRetry={() => void sports.refetch()} />}
      {sports.data?.length === 0 && <p>Chưa có môn thể thao đang hoạt động.</p>}
      {Boolean(sports.data?.length) && (
        <form
          className="content-panel identity-stack"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate(new FormData(event.currentTarget))
          }}
        >
          <label className="form-field">
            Môn thể thao
            <select name="sportId" required defaultValue="">
              <option value="" disabled>
                Chọn môn
              </option>
              {sports.data?.map((sport) => (
                <option key={sport.id} value={sport.id}>
                  {sport.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Tên sân
            <input name="name" maxLength={150} required />
          </label>
          <label className="form-field">
            Địa chỉ
            <input name="address" maxLength={255} required />
          </label>
          <label className="form-field">
            Thành phố
            <input name="city" maxLength={100} required />
          </label>
          {create.isError && <ErrorState title="Chưa tạo được sân" error={create.error} />}
          <div>
            <Button type="submit" disabled={create.isPending}>
              Tạo sân nháp
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
