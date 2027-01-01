from fastapi import FastAPI, UploadFile, File, HTTPException
from pathlib import Path
from tempfile import NamedTemporaryFile
import os
from nhanDien import du_doan_anh

app = FastAPI(
    title="API Nhan Dien Benh Cay",
    version="1.0.0"
)

@app.get("/")
def trang_chu():
    return {
        "thanhCong": True,
        "thongBao": "API AI dang hoat dong"
    }

@app.post("/nhan-dien")
async def nhan_dien(anh: UploadFile = File(...)):
    duong_dan_tam = None
    try:
        dinh_dang = Path(anh.filename or "").suffix.lower()

        if dinh_dang not in [".jpg", ".jpeg", ".png", ".webp"]:
            raise HTTPException(
                status_code=400,
                detail="Chi chap nhan anh JPG, JPEG, PNG hoac WEBP"
            )

        noi_dung = await anh.read()
        if not noi_dung:
            raise HTTPException(
                status_code=400,
                detail="Anh khong co du lieu"
            )

        with NamedTemporaryFile(
            suffix=dinh_dang,
            delete=False
        ) as tep_tam:
            tep_tam.write(noi_dung)
            duong_dan_tam = tep_tam.name
        ket_qua = du_doan_anh(duong_dan_tam)
        return {
            "thanhCong": True,
            "loaiCay": ket_qua["loaiCay"],
            "loaiCayHienThi": ket_qua["loaiCayHienThi"],
            "tinhTrang": ket_qua["tinhTrang"],
            "tinhTrangHienThi": ket_qua["tinhTrangHienThi"],
            "doTinCayLoaiCay": ket_qua["doTinCayLoaiCay"],
            "doTinCayTinhTrang": ket_qua["doTinCayTinhTrang"]
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Khong the nhan dien anh"
        )

    finally:
        if duong_dan_tam and os.path.exists(duong_dan_tam):
            os.remove(duong_dan_tam)

        await anh.close()
