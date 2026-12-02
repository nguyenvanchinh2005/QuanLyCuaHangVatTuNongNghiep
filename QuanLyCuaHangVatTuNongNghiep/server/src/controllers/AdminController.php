<?php
declare(strict_types=1);

final class AdminController
{
    public function __construct(private AdminData $adminData, private ?ActivityLog $nhatKy = null)
    {
    }

    /**
     * Đơn hàng chỉ trả khi người gọi có quyền don_hang.xem_tat_ca;
     * danh sách tài khoản chỉ trả khi có quyền tai_khoan.xem.
     */
    public function hienThiDuLieu(bool $kemDonHang = false, bool $kemTaiKhoan = false): void
    {
        JsonResponse::gui([
            'donHang' => $kemDonHang ? $this->adminData->danhSachDonHang() : [],
            'taiKhoan' => $kemTaiKhoan ? $this->adminData->danhSachTaiKhoan() : [],
        ]);
    }

    public function hienThiNhatKy(): void
    {
        JsonResponse::gui(['nhatKy' => $this->nhatKy?->danhSachGanDay() ?? []]);
    }
}
