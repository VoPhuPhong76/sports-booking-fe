import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import {
  getRecommendationSettings,
  saveRecommendationSettings,
  type RecommendationSettings,
} from './api'

export function Component() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const client = useQueryClient()
  const queryKey = ['admin-recommendation-settings', userId]
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) => getRecommendationSettings(signal, userId),
    enabled: Boolean(userId),
  })
  usePageLoading(settings.isLoading)
  const save = useMutation({
    mutationFn: (values: RecommendationSettings) => saveRecommendationSettings(values, userId),
    onSuccess: async (values) => {
      client.setQueryData(queryKey, values)
      await client.invalidateQueries({ queryKey: ['court-recommendations'] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const strategy = form.get('strategy')
    const modelVersion = form.get('modelVersion')
    if (strategy !== 'PERSONALIZED' && strategy !== 'POPULAR' && strategy !== 'RATING') return
    if (modelVersion !== 'V1' && modelVersion !== 'V2') return
    save.mutate({
      strategy,
      modelVersion,
      useBookings: form.has('useBookings'),
      useViews: form.has('useViews'),
    })
  }

  return (
    <div>
      <div className="page-heading">
        <h1>Cấu hình gợi ý sân</h1>
      </div>
      {settings.isPending && <SectionLoadingState label="Đang tải cấu hình…" />}
      {settings.isError && (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      )}
      {settings.data && (
        <form className="content-panel form-stack" onSubmit={submit}>
          <fieldset className="form-stack" disabled={save.isPending}>
            <legend>Dữ liệu cá nhân hóa</legend>
            <label>
              <input
                type="checkbox"
                name="useBookings"
                defaultChecked={settings.data.useBookings}
              />{' '}
              Lịch sử đặt sân
            </label>
            <label>
              <input type="checkbox" name="useViews" defaultChecked={settings.data.useViews} /> Lịch
              sử xem sân
            </label>
            <label>
              Chiến lược
              <select name="strategy" defaultValue={settings.data.strategy}>
                <option value="PERSONALIZED">Cá nhân hóa</option>
                <option value="POPULAR">Ưu tiên sân được đặt nhiều</option>
                <option value="RATING">Ưu tiên điểm đánh giá</option>
              </select>
            </label>
            <label>
              Phiên bản mô hình
              <select name="modelVersion" defaultValue={settings.data.modelVersion}>
                <option value="V1">V1 · Ưu tiên lịch sử đặt sân</option>
                <option value="V2">V2 · Tăng trọng số lượt xem</option>
              </select>
            </label>
          </fieldset>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu cấu hình'}
          </Button>
          {save.isSuccess && <p role="status">Đã lưu cấu hình gợi ý sân.</p>}
          {save.isError && <p role="alert">Chưa lưu được cấu hình. Vui lòng thử lại.</p>}
        </form>
      )}
    </div>
  )
}
