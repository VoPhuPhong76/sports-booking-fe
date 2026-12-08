import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '../primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataTable,
  DatePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FileUploader,
  FilterPanel,
  Modal,
  SearchBar,
  Skeleton,
  SkeletonGroup,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  ToastProvider,
  Tooltip,
  toast,
  type DataTableSort,
} from '../composite'

afterEach(() => {
  toast.clear()
})

describe('Design System Composite Components', () => {
  it('renders Card, Skeleton, and SkeletonGroup states', () => {
    const { rerender } = render(
      <Card variant="outline" size="sm" error="Không thể lưu thẻ">
        <CardHeader>
          <CardTitle>Sân cầu lông Quận 1</CardTitle>
          <CardDescription>6 sân thảm chuẩn thi đấu</CardDescription>
        </CardHeader>
        <CardContent>Nội dung chi tiết</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    )
    expect(screen.getByText('Sân cầu lông Quận 1')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể lưu thẻ')

    rerender(
      <Card loading>
        <CardContent>Ẩn khi đang tải</CardContent>
      </Card>,
    )
    expect(screen.queryByText('Ẩn khi đang tải')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Đang tải nội dung…' })).toBeInTheDocument()

    render(
      <>
        <Skeleton variant="circular" width={40} height={40} />
        <SkeletonGroup lines={2} label="Đang tải danh sách" />
      </>,
    )
    expect(screen.getByRole('status', { name: 'Đang tải danh sách' })).toBeInTheDocument()
  })

  it('renders DataTable with sorting, selection, loading, error, and empty states', async () => {
    const user = userEvent.setup()
    const onSortChange = vi.fn()
    const onSelectionChange = vi.fn()
    const onRetry = vi.fn()
    type Row = { id: string; name: string; price: number }
    const rows: Row[] = [
      { id: '1', name: 'Sân A', price: 120000 },
      { id: '2', name: 'Sân B', price: 150000 },
    ]
    const columns = [
      { key: 'name', header: 'Tên sân', sortable: true, render: (r: Row) => r.name },
      { key: 'price', header: 'Giá', render: (r: Row) => `${r.price}đ` },
    ]
    const sort: DataTableSort = { key: 'name', direction: 'asc' }

    const { rerender } = render(
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        sort={sort}
        onSortChange={onSortChange}
        selectable
        selectedKeys={['1']}
        onSelectionChange={onSelectionChange}
        responsiveCards
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Tên sân' }))
    expect(onSortChange).toHaveBeenCalledWith({ key: 'name', direction: 'desc' })

    const selectAll = screen.getByRole('checkbox', { name: 'Chọn tất cả dòng' })
    expect(selectAll).toHaveAttribute('aria-checked', 'mixed')
    await user.click(selectAll)
    expect(onSelectionChange).toHaveBeenCalledWith(['1', '2'])

    rerender(
      <DataTable columns={columns} data={[]} rowKey={(r) => r.id} loading skeletonRows={2} />,
    )
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')

    rerender(
      <DataTable
        columns={columns}
        data={[]}
        rowKey={(r) => r.id}
        error={new Error('Lỗi mạng')}
        onRetry={onRetry}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onRetry).toHaveBeenCalledOnce()

    rerender(
      <DataTable
        columns={columns}
        data={[]}
        rowKey={(r) => r.id}
        emptyTitle="Chưa có sân"
        emptyDescription="Thêm sân mới để bắt đầu."
      />,
    )
    expect(screen.getByText('Chưa có sân')).toBeInTheDocument()
  })

  it('selects enabled rows using their original index when row keys depend on it', async () => {
    const user = userEvent.setup()
    const onSelectionChange = vi.fn()
    render(
      <DataTable
        columns={[{ key: 'name', header: 'Tên sân', render: (row: string) => row }]}
        data={['Sân ngừng hoạt động', 'Sân đang hoạt động']}
        rowKey={(_row, index) => String(index)}
        isRowDisabled={(row) => row === 'Sân ngừng hoạt động'}
        selectable
        selectedKeys={['1']}
        onSelectionChange={onSelectionChange}
      />,
    )

    const selectAll = screen.getByRole('checkbox', { name: 'Chọn tất cả dòng' })
    expect(selectAll).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Chọn dòng 1' })).toBeDisabled()
    await user.click(selectAll)
    expect(onSelectionChange).toHaveBeenLastCalledWith([])
  })

  it('opens Modal, traps Escape, blocks closing when loading, and shows error', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    const { rerender } = render(
      <Modal
        open
        onClose={onClose}
        title="Xác nhận hủy đặt sân"
        description="Thao tác không thể hoàn tác"
        error="Không thể hủy ngay lúc này"
        footer={<Button onClick={onClose}>Đóng</Button>}
      >
        <p>Nội dung hộp thoại</p>
      </Modal>,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể hủy ngay lúc này')
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()

    onClose.mockClear()
    rerender(
      <Modal open loading onClose={onClose} title="Đang xử lý">
        <p>Vui lòng chờ</p>
      </Modal>,
    )
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows and dismisses Toast notifications', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <div>App</div>
      </ToastProvider>,
    )

    act(() => {
      toast.success('Đặt sân thành công', 'Mã đặt sân BK-101')
      toast.error('Thanh toán thất bại')
    })

    expect(screen.getByRole('status')).toHaveTextContent('Đặt sân thành công')
    expect(screen.getByRole('alert')).toHaveTextContent('Thanh toán thất bại')

    const closeButtons = screen.getAllByRole('button', { name: 'Đóng thông báo' })
    await user.click(closeButtons[0])
    expect(screen.queryByText('Đặt sân thành công')).not.toBeInTheDocument()
  })

  it('navigates Tabs with click and keyboard arrows', async () => {
    const user = userEvent.setup()
    render(
      <Tabs defaultValue="info" variant="outline">
        <TabList label="Thông tin sân">
          <Tab value="info">Tổng quan</Tab>
          <Tab value="slots">Khung giờ</Tab>
          <Tab value="disabled" disabled>
            Bảo trì
          </Tab>
        </TabList>
        <TabPanel value="info">Nội dung tổng quan</TabPanel>
        <TabPanel value="slots">Nội dung khung giờ</TabPanel>
        <TabPanel value="disabled">Ẩn</TabPanel>
      </Tabs>,
    )

    const infoTab = screen.getByRole('tab', { name: 'Tổng quan' })
    infoTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Khung giờ' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Nội dung khung giờ')
  })

  it('opens DropdownMenu and Tooltip with keyboard and pointer interactions', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn()

    render(
      <>
        <DropdownMenu>
          <DropdownMenuTrigger>Thao tác</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}>Chỉnh sửa</DropdownMenuItem>
            <DropdownMenuItem danger disabled>
              Xóa sân
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip content="Xem hướng dẫn đặt sân">
          <Button variant="ghost">Trợ giúp</Button>
        </Tooltip>
      </>,
    )

    await user.click(screen.getByRole('button', { name: 'Thao tác' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Chỉnh sửa' }))
    expect(onEdit).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    const helpBtn = screen.getByRole('button', { name: 'Trợ giúp' })
    fireEvent.mouseEnter(helpBtn.parentElement!)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Xem hướng dẫn đặt sân')
    fireEvent.mouseLeave(helpBtn.parentElement!)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('selects date in DatePicker and respects min boundary', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <DatePicker
        label="Ngày chơi"
        value="2026-12-10"
        min="2026-12-08"
        onValueChange={onValueChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Ngày chơi/ }))
    expect(screen.getByRole('dialog', { name: 'Chọn ngày trên lịch' })).toBeInTheDocument()

    const disabledDay = screen.getByRole('gridcell', { name: '05/12/2026' })
    expect(disabledDay).toBeDisabled()

    await user.click(screen.getByRole('gridcell', { name: '15/12/2026' }))
    expect(onValueChange).toHaveBeenCalledWith('2026-12-15')
  })

  it('submits embedded search without nesting forms or applying parent filters', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    const onApply = vi.fn()
    const { container } = render(
      <FilterPanel onApply={onApply}>
        <SearchBar embedded label="Tìm sân" onSearch={onSearch} />
      </FilterPanel>,
    )

    expect(container.querySelector('form form')).toBeNull()
    await user.type(screen.getByRole('searchbox', { name: 'Tìm sân' }), 'Quận 7{Enter}')
    expect(onSearch).toHaveBeenLastCalledWith('Quận 7')
    expect(onApply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }))
    expect(onSearch).toHaveBeenCalledTimes(2)
    expect(onApply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply).toHaveBeenCalledOnce()
  })

  it('handles SearchBar, FilterPanel, and FileUploader validation', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    const onApply = vi.fn()
    const onReset = vi.fn()
    const onChipRemove = vi.fn()

    function UploadHarness() {
      const [files, setFiles] = useState<File[]>([])
      return (
        <FileUploader
          accept="image/png"
          maxSizeBytes={100}
          files={files}
          onFilesSelect={setFiles}
          onRemove={(idx) => setFiles((prev) => prev.filter((_, i) => i !== idx))}
        />
      )
    }

    render(
      <>
        <SearchBar placeholder="Tìm sân cầu lông" onSearch={onSearch} />
        <FilterPanel
          activeCount={1}
          chips={[{ key: 'city', label: 'TP.HCM', onRemove: onChipRemove }]}
          onApply={onApply}
          onReset={onReset}
        >
          <span>Trường lọc</span>
        </FilterPanel>
        <UploadHarness />
      </>,
    )

    const searchInput = screen.getByRole('searchbox', { name: 'Tìm sân cầu lông' })
    await user.type(searchInput, 'Quận 7')
    await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }))
    expect(onSearch).toHaveBeenCalledWith('Quận 7')

    await user.click(screen.getByRole('button', { name: 'Bỏ lọc TP.HCM' }))
    expect(onChipRemove).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(onReset).toHaveBeenCalledOnce()

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const invalidFile = new File(['hello'], 'doc.pdf', { type: 'application/pdf' })
    fireEvent.change(fileInput, { target: { files: [invalidFile] } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Định dạng tệp "doc.pdf" không được hỗ trợ.',
    )

    const validFile = new File(['ok'], 'court.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [validFile] } })
    expect(screen.getByText('court.png')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xóa tệp court.png' }))
    expect(screen.queryByText('court.png')).not.toBeInTheDocument()
  })
})
