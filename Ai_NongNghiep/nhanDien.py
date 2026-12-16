import sys
from pathlib import Path

import torch
import torch.nn.functional as F
from PIL import Image
from torchvision import models, transforms

THU_MUC_MO_HINH = Path(__file__).resolve().parent / "moHinh"
DUONG_DAN_MO_HINH_CAY = THU_MUC_MO_HINH / "nhanDienCay.pth"
DUONG_DAN_MO_HINH_BENH = THU_MUC_MO_HINH / "nhanDienBenh.pth"

BENH_THEO_CAY = {
    "caChua": ["caChuaDom", "caChuaKhoe"],
    "caPhe": ["caPheKhoe", "caPheThanThu"],
    "khoaiTay": ["khoaiTayKhoe", "khoaiTayThoi"],
    "lua": ["luaDaoOn", "luaKhoVan", "luaKhoe"],
    "mongToi": ["mongToiDomMatCua", "mongToiKhoe"],
    "ot": ["otBoTri", "otKhoe"],
}

TEN_CAY_TIENG_VIET = {
    "caChua": "Cà chua",
    "caPhe": "Cà phê",
    "khoaiTay": "Khoai tây",
    "lua": "Lúa",
    "mongToi": "Mồng tơi",
    "ot": "Ớt",
}

TEN_TINH_TRANG_TIENG_VIET = {
    "caChuaDom": "Cà chua bị bệnh đốm",
    "caChuaKhoe": "Cà chua khỏe",
    "caPheKhoe": "Cà phê khỏe",
    "caPheThanThu": "Cà phê bị bệnh thán thư",
    "khoaiTayKhoe": "Khoai tây khỏe",
    "khoaiTayThoi": "Khoai tây bị thối",
    "luaDaoOn": "Lúa bị đạo ôn",
    "luaKhoVan": "Lúa bị khô vằn",
    "luaKhoe": "Lúa khỏe",
    "mongToiDomMatCua": "Mồng tơi bị đốm mắt cua",
    "mongToiKhoe": "Mồng tơi khỏe",
    "otBoTri": "Ớt bị bọ trĩ",
    "otKhoe": "Ớt khỏe",
}

THIET_BI = torch.device("cuda" if torch.cuda.is_available() else "cpu")

bien_doi_anh = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


def tai_mo_hinh(duong_dan):
    checkpoint = torch.load(duong_dan, map_location=THIET_BI, weights_only=False)
    ten_nhan = checkpoint["tenNhan"]

    mo_hinh = models.resnet18(weights=None)
    mo_hinh.fc = torch.nn.Linear(mo_hinh.fc.in_features, len(ten_nhan))
    mo_hinh.load_state_dict(checkpoint["modelStateDict"])
    mo_hinh = mo_hinh.to(THIET_BI)
    mo_hinh.eval()

    return mo_hinh, ten_nhan


mo_hinh_cay, nhan_cay = tai_mo_hinh(DUONG_DAN_MO_HINH_CAY)
mo_hinh_benh, nhan_benh = tai_mo_hinh(DUONG_DAN_MO_HINH_BENH)


def du_doan_anh(duong_dan_anh):
    anh = Image.open(duong_dan_anh).convert("RGB")
    anh = bien_doi_anh(anh).unsqueeze(0).to(THIET_BI)

    with torch.no_grad():
        ket_qua_cay = mo_hinh_cay(anh)
        vi_tri_cay = torch.argmax(ket_qua_cay, dim=1).item()
        loai_cay = nhan_cay[vi_tri_cay]

        ket_qua_benh = mo_hinh_benh(anh)
        xac_suat_benh = F.softmax(ket_qua_benh, dim=1)[0]

        benh_hop_le = BENH_THEO_CAY[loai_cay]
        cac_vi_tri_benh = [
            i for i, ten_benh in enumerate(nhan_benh)
            if ten_benh in benh_hop_le
        ]
        vi_tri_tot_nhat = max(
            cac_vi_tri_benh,
            key=lambda i: xac_suat_benh[i].item()
        )
        tinh_trang = nhan_benh[vi_tri_tot_nhat]

    loai_cay_hien_thi = TEN_CAY_TIENG_VIET.get(loai_cay, loai_cay)
    tinh_trang_hien_thi = TEN_TINH_TRANG_TIENG_VIET.get(tinh_trang, tinh_trang)

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    print(f"Loai cay: {loai_cay_hien_thi}")
    print(f"Tinh trang: {tinh_trang_hien_thi}")

    return {
        "loaiCay": loai_cay,
        "loaiCayHienThi": loai_cay_hien_thi,
        "tinhTrang": tinh_trang,
        "tinhTrangHienThi": tinh_trang_hien_thi
    }


if __name__ == "__main__":
    duong_dan_anh = r"C:\QuanLyCuaHangVatTuNongNghiep\AI_NongNghiep\test.jpg"
    du_doan_anh(duong_dan_anh)
