import { z } from 'zod'
import { ApiError } from '@/shared/api/errors'

const sepayFormSchema = z.object({
  action: z.enum([
    'https://pay-sandbox.sepay.vn/v1/checkout/init',
    'https://pay.sepay.vn/v1/checkout/init',
  ]),
  method: z.literal('POST'),
  fields: z.array(z.object({ name: z.string().min(1), value: z.string() })).min(1),
})

export function clearSePayForms() {
  document.querySelectorAll('form[data-sepay-checkout]').forEach((form) => form.remove())
}

export function submitSePayForm(value: unknown): HTMLFormElement {
  const parsed = sepayFormSchema.safeParse(value)
  if (!parsed.success) {
    throw new ApiError(
      502,
      'INVALID_CHECKOUT_FORM',
      'Chưa thể mở trang thanh toán. Vui lòng cập nhật trạng thái và thử lại.',
    )
  }
  clearSePayForms()
  const form = document.createElement('form')
  form.setAttribute('action', parsed.data.action)
  form.setAttribute('method', parsed.data.method)
  form.setAttribute('target', '_self')
  form.setAttribute('enctype', 'application/x-www-form-urlencoded')
  form.setAttribute('accept-charset', 'UTF-8')
  form.dataset.sepayCheckout = 'true'
  form.hidden = true
  for (const field of parsed.data.fields) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = field.name
    input.value = field.value
    form.append(input)
  }
  document.body.append(form)
  try {
    // Inputs named submit/method/action must not shadow the native submission method.
    HTMLFormElement.prototype.submit.call(form)
  } catch (error) {
    form.remove()
    throw error
  }
  return form
}
