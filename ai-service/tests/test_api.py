from fastapi.testclient import TestClient

from app.main import app

c = TestClient(app)


def test_health():
    r = c.get("/health")
    assert r.status_code == 200 and r.json()["menu_items"] == 49


def test_harga_menu():
    r = c.post("/v1/chat", json={"message": "Berapa harga Nasi Rendang Khas Pariaman?"})
    assert r.status_code == 200
    assert "44.500" in r.json()["answer"]


def test_varian_dan_penyajian():
    a = c.post("/v1/chat", json={"message": "Chicken Ricebowl sausnya apa saja?"}).json()["answer"]
    assert "Teriyaki" in a and "Black Pepper" in a
    a = c.post("/v1/chat", json={"message": "Japanese Coffee bisa panas?"}).json()["answer"]
    assert "dingin" in a


def test_rekomendasi_dengan_budget():
    a = c.post("/v1/chat", json={"message": "makanan berat di bawah 30 ribu apa?"}).json()["answer"]
    assert "Chicken Ricebowl" in a and "Nasi Rendang" not in a


def test_tolak_di_luar_konteks():
    r = c.post("/v1/chat", json={"message": "Siapa presiden pertama Indonesia?"}).json()
    assert r["intent"] == "di_luar_konteks" and "hanya bisa membantu" in r["answer"]


def test_tidak_bisa_memesan_lewat_chat():
    r = c.post("/v1/chat", json={"message": "tolong pesankan 2 nasi rendang"}).json()
    assert r["intent"] == "pemesanan" and "belum bisa membuat pesanan" in r["answer"]


def test_input_tidak_valid():
    assert c.post("/v1/chat", json={"message": "   "}).status_code == 422
    assert c.post("/v1/chat", json={"message": "a" * 501}).status_code == 422
    assert c.post("/v1/chat", json={}).status_code == 422


def test_intent_endpoint():
    r = c.post("/v1/intent", json={"text": "alamat cafe di mana?"}).json()
    assert r["intent"] == "info_cafe"
