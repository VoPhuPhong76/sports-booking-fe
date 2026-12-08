import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  CheckboxGroup,
  Input,
  RadioGroup,
  Select,
  Switch,
  Textarea,
} from '../primitives'

describe('Design System Foundation Primitives', () => {
  it('renders Button with variants, sizes, and loading state', () => {
    const onClick = vi.fn()
    render(
      <Button variant="outline" size="lg" loading onClick={onClick}>
        Lưu thay đổi
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Lưu thay đổi' })
    expect(button).toHaveClass('button', 'button-outline', 'button-lg')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('renders Input for text/email/password with visibility toggle, error, and loading', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Input
          label="Email"
          type="email"
          size="sm"
          variant="secondary"
          error="Email không hợp lệ"
        />
        <Input label="Mật khẩu" type="password" defaultValue="secret123" />
        <Input label="Đang tải" loading />
      </>,
    )

    const emailInput = screen.getByLabelText('Email')
    expect(emailInput).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Email không hợp lệ')
    expect(emailInput).toHaveAccessibleDescription('Email không hợp lệ')

    const passwordInput = screen.getByLabelText('Mật khẩu')
    expect(passwordInput).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    const loadingInput = screen.getByLabelText('Đang tải')
    expect(loadingInput).toBeDisabled()
    expect(loadingInput).toHaveAttribute('aria-busy', 'true')
  })

  it('renders single Select and multi-select with chips and search', async () => {
    const user = userEvent.setup()
    const onSingleChange = vi.fn()

    function MultiHarness() {
      const [values, setValues] = useState<string[]>(['badminton'])
      return (
        <Select
          multiple
          label="Môn thể thao"
          values={values}
          onValuesChange={setValues}
          options={[
            { value: 'badminton', label: 'Cầu lông' },
            { value: 'football', label: 'Bóng đá' },
            { value: 'tennis', label: 'Quần vợt', disabled: true },
          ]}
        />
      )
    }

    render(
      <>
        <Select
          label="Thành phố"
          placeholder="Chọn thành phố"
          options={[
            { value: 'hcm', label: 'TP.HCM' },
            { value: 'hn', label: 'Hà Nội' },
          ]}
          onValueChange={onSingleChange}
        />
        <MultiHarness />
      </>,
    )

    await user.selectOptions(screen.getByLabelText('Thành phố'), 'hcm')
    expect(onSingleChange).toHaveBeenCalledWith('hcm')

    const combobox = screen.getByRole('combobox', { name: 'Môn thể thao' })
    await user.click(combobox)
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true')
    expect(screen.getByRole('option', { name: 'Quần vợt' })).toBeDisabled()

    await user.click(screen.getByRole('option', { name: 'Bóng đá' }))
    expect(screen.getByRole('button', { name: 'Bỏ chọn Bóng đá' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Bỏ chọn Cầu lông' }))
    expect(screen.queryByRole('button', { name: 'Bỏ chọn Cầu lông' })).not.toBeInTheDocument()
  })

  it('renders Textarea with character counter and validation error', async () => {
    const user = userEvent.setup()
    render(
      <Textarea
        label="Ghi chú"
        maxLength={100}
        showCount
        variant="outline"
        size="lg"
        error="Vui lòng nhập ghi chú"
      />,
    )
    const textarea = screen.getByLabelText('Ghi chú')
    expect(screen.getByText('0 / 100')).toBeInTheDocument()
    await user.type(textarea, 'Đặt sân tối')
    expect(screen.getByText('11 / 100')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng nhập ghi chú')
  })

  it('renders Checkbox, CheckboxGroup, RadioGroup, and Switch with accessible states', async () => {
    const user = userEvent.setup()

    function ChoiceHarness() {
      const [amenities, setAmenities] = useState<string[]>(['wifi'])
      const [payment, setPayment] = useState('sepay')
      const [enabled, setEnabled] = useState(false)
      return (
        <>
          <Checkbox label="Chọn một phần" indeterminate />
          <CheckboxGroup
            label="Tiện ích"
            values={amenities}
            onValuesChange={setAmenities}
            options={[
              { value: 'wifi', label: 'Wifi miễn phí' },
              { value: 'parking', label: 'Bãi giữ xe' },
            ]}
          />
          <RadioGroup
            label="Thanh toán"
            value={payment}
            onValueChange={setPayment}
            options={[
              { value: 'sepay', label: 'Chuyển khoản SePay' },
              { value: 'cash', label: 'Tại sân' },
            ]}
          />
          <Switch label="Nhận thông báo" checked={enabled} onCheckedChange={setEnabled} />
        </>
      )
    }

    render(<ChoiceHarness />)
    expect(screen.getByLabelText('Chọn một phần')).toHaveAttribute('aria-checked', 'mixed')

    await user.click(screen.getByLabelText('Bãi giữ xe'))
    expect(screen.getByLabelText('Bãi giữ xe')).toBeChecked()

    await user.click(screen.getByLabelText('Tại sân'))
    expect(screen.getByLabelText('Tại sân')).toBeChecked()
    expect(screen.getByLabelText('Chuyển khoản SePay')).not.toBeChecked()

    const switchBtn = screen.getByRole('switch', { name: 'Nhận thông báo' })
    expect(switchBtn).toHaveAttribute('aria-checked', 'false')
    await user.click(switchBtn)
    expect(switchBtn).toHaveAttribute('aria-checked', 'true')
  })

  it('renders Badge variants, removable button, and Avatar fallback on image error', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    render(
      <>
        <Badge variant="success" dot onRemove={onRemove} removeLabel="Gỡ trạng thái">
          Đang mở cửa
        </Badge>
        <Avatar src="https://example.com/broken.png" name="Nguyễn Văn An" status="online" />
      </>,
    )

    expect(screen.getByText('Đang mở cửa')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Gỡ trạng thái' }))
    expect(onRemove).toHaveBeenCalledOnce()

    const img = screen.getByRole('img', { name: 'Nguyễn Văn An' })
    fireEvent.error(img)
    expect(screen.getByText('VA')).toBeInTheDocument()
  })
})
