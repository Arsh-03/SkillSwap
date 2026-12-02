import os
import tempfile

import httpx
import pytest
from fastapi.testclient import TestClient

# Use an isolated temporary SQLite database for tests
_test_db_fd, _test_db_path = tempfile.mkstemp(suffix=".db")
os.close(_test_db_fd)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_test_db_path}"

from app.main import app  # noqa: E402
from app.services.gemini_pool import GeminiKeyPool, normalize_indian_transcript  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    if os.path.exists(_test_db_path):
        os.remove(_test_db_path)


def _login_client(test_client: TestClient, *, role: str, name: str, github_handle: str = "maazkole", email: str | None = None) -> dict:
    res = test_client.post(
        "/api/v1/auth/login",
        json={
            "role": role,
            "provider": "google",
            "name": name,
            "github_handle": github_handle,
            "email": email,
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_health(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert "voice" in data["ai_pools"]
    assert "contract" in data["ai_pools"]


def test_gemini_key_pool_rotation_and_accent_fallback():
    pool = GeminiKeyPool(["key-a", "key-b", "key-c"], pool_name="voice")
    assert pool.next_key() == (0, "key-a")
    assert pool.next_key() == (1, "key-b")
    assert pool.next_key() == (2, "key-c")
    assert pool.next_key() == (0, "key-a")

    # Multi-language Indian accent normalization (kn, hi, mr, en)
    assert "rupees" in normalize_indian_transcript("Masala Dosa 55 ರೂಪಾಯಿ", "kn")
    assert "out of stock" in normalize_indian_transcript("Filter Coffee ಖಾಲಿ", "kn")
    assert "out of stock" in normalize_indian_transcript("Samosa खतम", "hi")
    assert "out of stock" in normalize_indian_transcript("Vada Pav संपले", "mr")
    assert "rupees" in normalize_indian_transcript("Cutting Chai 12 bucks", "en")


@pytest.mark.anyio
async def test_gemini_key_pool_failover_on_429(monkeypatch):
    pool = GeminiKeyPool(["k1", "k2", "k3"], pool_name="contract")
    attempted_keys = []

    async def fake_call(self, api_key: str, prompt: str, system_instruction: str = "") -> str:
        attempted_keys.append(api_key)
        if api_key in ("k1", "k2"):
            req = httpx.Request("POST", "https://example.com")
            resp = httpx.Response(429, request=req)
            raise httpx.HTTPStatusError("Rate limited", request=req, response=resp)
        return "ok-from-k3"

    monkeypatch.setattr(GeminiKeyPool, "_call_gemini", fake_call)
    result, source = await pool.generate_with_fallback(
        prompt="hello",
        fallback_fn=lambda: "fallback",
    )
    assert attempted_keys == ["k1", "k2", "k3"]
    assert result == "ok-from-k3"
    assert source == "gemini:contract:slot-2"
    assert pool.failover_count == 2


def test_list_seeded_shops(client: TestClient):
    res = client.get("/api/v1/shops")
    assert res.status_code == 200
    shops = res.json()
    assert len(shops) >= 4
    names = {s["name"] for s in shops}
    assert "Annapurna Darshini" in names
    assert "Shri Ganesh Tailors" in names
    assert "Mahalaxmi Chai & Snacks" in names
    assert "Kaveri Stationers & Xerox" in names

    # Filter by status
    live_res = client.get("/api/v1/shops", params={"status": "live"})
    assert live_res.status_code == 200
    assert all(s["status"] == "live" for s in live_res.json())

    # Search filter
    search_res = client.get("/api/v1/shops", params={"search": "Darshini"})
    assert search_res.status_code == 200
    assert any(s["slug"] == "annapurna-darshini" for s in search_res.json())


def test_get_shop_by_slug_and_404(client: TestClient):
    res = client.get("/api/v1/shops/annapurna-darshini")
    assert res.status_code == 200
    data = res.json()
    assert data["shop"]["name"] == "Annapurna Darshini"
    assert len(data["menu_items"]) >= 3
    assert data["whatsapp_url"].startswith("https://wa.me/")
    assert data["upi_url"].startswith("upi://pay?")
    assert data["sprint"]["badge_hash"] is not None

    not_found = client.get("/api/v1/shops/non-existent-shop-xyz")
    assert not_found.status_code == 404
    err = not_found.json()
    assert err["code"] == "SHOP_NOT_FOUND"


def test_feed_swipe_undo_3_chat_limit_and_ai_contract_flow():
    with TestClient(app) as vendor_client, \
         TestClient(app) as alpha_client, \
         TestClient(app) as beta_client, \
         TestClient(app) as gamma_client, \
         TestClient(app) as delta_client:
        _login_client(vendor_client, role="vendor", name="Mahesh Hegde", email="mahesh@shop.local")
        _login_client(alpha_client, role="student", name="Student 1", github_handle="student_alpha", email="alpha@klsgit.edu.in")
        _login_client(beta_client, role="student", name="Student 2", github_handle="student_beta", email="beta@klsgit.edu.in")
        _login_client(gamma_client, role="student", name="Student 3", github_handle="student_gamma", email="gamma@klsgit.edu.in")
        _login_client(delta_client, role="student", name="Student 4", github_handle="student_delta", email="delta@klsgit.edu.in")

        # 1. Create a fresh shop via intake/scaffold (vendor only)
        scaffold_res = vendor_client.post(
            "/api/v1/intake/scaffold",
            json={
                "shop_name": "Belagavi Bakers Hub",
                "category": "bakery",
                "owner_name": "Mahesh Hegde",
                "whatsapp_number": "+919845077788",
                "upi_id": "maheshbakers@okaxis",
                "language": "kn",
                "location_area": "Rani Chennamma Nagar, Belagavi",
                "distance_km": 1.2,
                "latitude": 15.8250,
                "longitude": 74.4950,
                "voice_transcript": "Veg Puff 20 rupees, Dilpasand 30 rupees, Masala Bun 25 rupees",
                "brochure_name": "bakery_menu.pdf",
            },
        )
        assert scaffold_res.status_code == 201
        created = scaffold_res.json()
        shop_id = created["shop"]["id"]
        assert "Belagavi Bakers Hub" in created["shop"]["requirements_md"]
        assert created["shop"]["radius_km_stage"] == 2

        # 2. Fetch swipe feed (Rapido expanding radius)
        feed_res = alpha_client.get("/api/v1/feed")
        assert feed_res.status_code == 200
        feed = feed_res.json()
        assert feed["current_radius_km"] in (2, 5, 10)
        assert any(item["id"] == shop_id for item in feed["items"])

        # 3. Swipe down -> bucket, then undo -> restores
        down_res = alpha_client.post(
            f"/api/v1/feed/{shop_id}/swipe",
            json={"student_github": "student_alpha", "action": "down"},
        )
        assert down_res.status_code == 200
        assert down_res.json()["action"] == "down"

        works_bucket = alpha_client.get("/api/v1/works").json()
        assert any(b["id"] == shop_id for b in works_bucket["bucketed_shops"])

        undo_res = alpha_client.post(
            f"/api/v1/feed/{shop_id}/swipe",
            json={"student_github": "student_alpha", "action": "undo"},
        )
        assert undo_res.status_code == 200
        assert undo_res.json()["undone_action"] == "down"

        # 4. 3 students swipe right -> opens 3 concurrent chats; 4th student hits 409 limit
        chat_ids = []
        for idx, (sc, handle) in enumerate(
            [
                (alpha_client, "student_alpha"),
                (beta_client, "student_beta"),
                (gamma_client, "student_gamma"),
            ],
            start=1,
        ):
            r = sc.post(
                f"/api/v1/feed/{shop_id}/swipe",
                json={
                    "student_github": handle,
                    "student_name": f"Student {idx}",
                    "action": "right",
                },
            )
            assert r.status_code == 200
            chat_ids.append(r.json()["chat_thread"]["id"])

        fourth = delta_client.post(
            f"/api/v1/feed/{shop_id}/swipe",
            json={"student_github": "student_delta", "student_name": "Student 4", "action": "right"},
        )
        assert fourth.status_code == 409
        assert fourth.json()["code"] == "MAX_ACTIVE_CHATS_REACHED"

        # 5. AI Chat-to-Contract Q&A + Drafting + Mutual E-Sign
        target_chat_id = chat_ids[0]

        # Another student cannot access student_alpha's chat thread
        forbidden_chat = beta_client.get(f"/api/v1/chats/{target_chat_id}/messages")
        assert forbidden_chat.status_code == 403

        # Message without price/deadline
        msg1 = alpha_client.post(
            f"/api/v1/chats/{target_chat_id}/messages",
            json={"sender_role": "student", "content": "Namaste Mahesh ji! I can build your bakery storefront."},
        )
        assert msg1.status_code == 201

        # Initiate contract -> AI asks missing questions
        init_1 = vendor_client.post(f"/api/v1/chats/{target_chat_id}/contract/initiate")
        assert init_1.status_code == 200
        d1 = init_1.json()
        assert d1["chat"]["contract_status"] == "gathering_info"
        assert set(d1["missing_fields"]) == {"agreed_price_inr", "agreed_deadline"}

        # Student + Vendor provide price and deadline in chat
        msg2 = alpha_client.post(
            f"/api/v1/chats/{target_chat_id}/messages",
            json={"sender_role": "student", "content": "I can deliver within 48 hours for ₹500."},
        )
        assert msg2.status_code == 201

        msg3 = vendor_client.post(
            f"/api/v1/chats/{target_chat_id}/messages",
            json={"sender_role": "vendor", "content": "Agreed! ₹500 within 48 hours works for me."},
        )
        assert msg3.status_code == 201

        init_2 = vendor_client.post(f"/api/v1/chats/{target_chat_id}/contract/initiate")
        assert init_2.status_code == 200
        d2 = init_2.json()
        assert d2["chat"]["contract_status"] == "drafted"
        assert d2["chat"]["agreed_price_inr"] == 500
        assert "48 hours" in d2["chat"]["agreed_deadline"]
        assert "SkillSwap Street Micro-Contract" in d2["chat"]["contract_md"]

        # Student cannot sign as vendor (403)
        bad_sign = alpha_client.post(f"/api/v1/chats/{target_chat_id}/contract/sign", json={"party": "vendor"})
        assert bad_sign.status_code == 403

        # Vendor signs first
        sign_v = vendor_client.post(f"/api/v1/chats/{target_chat_id}/contract/sign", json={"party": "vendor"})
        assert sign_v.status_code == 200
        assert sign_v.json()["chat"]["vendor_signed"] is True
        assert sign_v.json()["chat"]["contract_status"] == "drafted"

        # Student signs -> gig locked, shop sprint_active, competing 2 chats closed
        sign_s = alpha_client.post(f"/api/v1/chats/{target_chat_id}/contract/sign", json={"party": "student"})
        assert sign_s.status_code == 200
        signed_data = sign_s.json()
        assert signed_data["chat"]["contract_status"] == "signed"
        assert signed_data["chat"]["status"] == "awarded"
        assert signed_data["shop_status"] == "sprint_active"
        assert signed_data["competing_chats_closed"] == 2

        # Verify works endpoint reflects awarded contract
        works_after = alpha_client.get("/api/v1/works").json()
        assert any(c["id"] == target_chat_id for c in works_after["awarded_contracts"])


def test_student_profile_endpoint():
    with TestClient(app) as student_client:
        _login_client(student_client, role="student", name="Maaz Kole", github_handle="maazkole", email="maaz@klsgit.edu.in")
        res = student_client.get("/api/v1/profile/maazkole")
        assert res.status_code == 200
        prof = res.json()
        assert prof["github_handle"] == "maazkole"
        assert prof["shipped_count"] >= 1
        assert any(s["shop_slug"] == "annapurna-darshini" for s in prof["shipped_shops"])
        assert "First Street Ship" in prof["badges"]


def test_intake_scaffold_voice_update_order_and_sprint_lifecycle():
    with TestClient(app) as vendor_client, TestClient(app) as student_client:
        _login_client(vendor_client, role="vendor", name="Vinayak Bhat", email="vinayak@shop.local")
        _login_client(student_client, role="student", name="MuhammadMaaz Kole", github_handle="maazkole", email="maaz2@klsgit.edu.in")

        # 1. Intake scaffold
        scaffold_payload = {
            "shop_name": "Udupi Sagar Tiffins",
            "category": "food_stall",
            "owner_name": "Vinayak Bhat",
            "whatsapp_number": "+919845099887",
            "upi_id": "vinayak@okaxis",
            "language": "kn",
            "location_area": "Near KLS GIT Gate, Belagavi",
            "distance_km": 0.3,
            "voice_transcript": "Idli Vada 35 rupees, Masala Dosa 55 rupees, Filter Coffee 20 rupees, open 7 AM to 9 PM",
            "menu_image_hint": "handwritten_board_darshini",
        }
        res = vendor_client.post("/api/v1/intake/scaffold", json=scaffold_payload)
        assert res.status_code == 201
        created = res.json()
        shop = created["shop"]
        menu_items = created["menu_items"]
        sprint = created["sprint"]

        assert shop["slug"] == "udupi-sagar-tiffins"
        assert shop["status"] == "scaffolded"
        assert shop["timings"] == "7:00 AM - 9:00 PM"
        assert len(menu_items) == 3
        assert any(m["name"] == "Idli Vada" and m["local_name"] == "ಇಡ್ಲಿ ವಡಾ" and m["price_inr"] == 35 for m in menu_items)
        assert sprint["status"] == "open"
        assert len(sprint["tasks"]) == 3

        shop_id = shop["id"]
        sprint_id = sprint["id"]

        # 2. Voice update (vendor only)
        assert student_client.patch(
            f"/api/v1/shops/{shop_id}/voice-update",
            json={"voice_command": "Masala Dosa 60 rupees", "language": "kn"},
        ).status_code == 403

        voice_res = vendor_client.patch(
            f"/api/v1/shops/{shop_id}/voice-update",
            json={"voice_command": "Masala Dosa 60 rupees, Filter Coffee out of stock", "language": "kn"},
        )
        assert voice_res.status_code == 200
        voice_data = voice_res.json()
        assert "Masala Dosa" in voice_data["updated_items"]
        assert "Filter Coffee" in voice_data["updated_items"]

        updated_menu = {m["name"]: m for m in voice_data["menu_items"]}
        assert updated_menu["Masala Dosa"]["price_inr"] == 60
        assert updated_menu["Filter Coffee"]["in_stock"] is False

        # 3. Place customer order (public customer storefront endpoint)
        masala_dosa = updated_menu["Masala Dosa"]
        with TestClient(app) as public_client:
            order_res = public_client.post(
                f"/api/v1/shops/{shop_id}/orders",
                json={
                    "customer_name": "Arsh",
                    "customer_phone": "+919900112233",
                    "payment_method": "upi",
                    "items": [
                        {
                            "menu_item_id": masala_dosa["id"],
                            "name": masala_dosa["name"],
                            "qty": 2,
                            "price_inr": masala_dosa["price_inr"],
                        }
                    ],
                },
            )
            assert order_res.status_code == 201
            order_data = order_res.json()
            assert order_data["total_inr"] == 120
            assert order_data["whatsapp_url"].startswith("https://wa.me/919845099887")
            assert "am=120" in order_data["upi_url"]

        # 4. List sprints & claim & complete
        sprints_res = student_client.get("/api/v1/sprints", params={"status": "open"})
        assert sprints_res.status_code == 200
        assert any(s["id"] == sprint_id for s in sprints_res.json())

        claim_res = student_client.post(
            f"/api/v1/sprints/{sprint_id}/claim",
            json={
                "team_name": "Matrix",
                "student_1_name": "MuhammadMaaz Kole",
                "student_1_github": "maazkole",
                "student_2_name": "Rashmi Ramesh Jiddi",
                "student_2_github": "rashmijiddi",
            },
        )
        assert claim_res.status_code == 200
        claimed = claim_res.json()
        assert claimed["status"] == "claimed"

        completed_tasks = [{**t, "done": True} for t in claimed["tasks"]]
        patch_res = student_client.patch(
            f"/api/v1/sprints/{sprint_id}",
            json={"tasks": completed_tasks, "complete": True},
        )
        assert patch_res.status_code == 200
        completed = patch_res.json()
        assert completed["status"] == "completed"
        assert completed["badge_hash"].startswith("gh-badge-")


def test_auth_logout_session_invalidation_and_idempotency():
    with TestClient(app) as anon_client:
        # Unauthenticated requests to protected routes & logout must fail with 401
        assert anon_client.get("/api/v1/auth/me").status_code == 401
        assert anon_client.get("/api/v1/feed").status_code == 401
        assert anon_client.post("/api/v1/auth/logout").status_code == 401

        # Invalid OTP rejected on phone login
        bad_otp = anon_client.post(
            "/api/v1/auth/login",
            json={
                "role": "student",
                "provider": "phone",
                "name": "Test Student",
                "github_handle": "testuser",
                "phone": "+919845012345",
                "otp_code": "0000",
            },
        )
        assert bad_otp.status_code == 401

        # Valid login issues HttpOnly cookie
        login_res = anon_client.post(
            "/api/v1/auth/login",
            json={
                "role": "student",
                "provider": "phone",
                "name": "Test Student",
                "github_handle": "testuser",
                "phone": "+919845012345",
                "otp_code": "4829",
            },
        )
        assert login_res.status_code == 200
        raw_cookie = login_res.cookies.get("skillswap_session")
        assert raw_cookie
        set_cookie_hdr = login_res.headers.get("set-cookie", "").lower()
        assert "httponly" in set_cookie_hdr
        assert "samesite=lax" in set_cookie_hdr
        assert "path=/" in set_cookie_hdr

        # Authenticated /me succeeds
        me_res = anon_client.get("/api/v1/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["github_handle"] == "testuser"

        # Logout revokes session & clears cookie with matching attributes
        logout_1 = anon_client.post("/api/v1/auth/logout", cookies={"skillswap_session": raw_cookie})
        assert logout_1.status_code == 200
        assert logout_1.json()["status"] == "logged_out"
        del_cookie_hdr = logout_1.headers.get("set-cookie", "").lower()
        assert "httponly" in del_cookie_hdr
        assert "samesite=lax" in del_cookie_hdr
        assert "path=/" in del_cookie_hdr

        # Calling logout a second time with the same session cookie is idempotent
        logout_2 = anon_client.post("/api/v1/auth/logout", cookies={"skillswap_session": raw_cookie})
        assert logout_2.status_code == 200
        assert logout_2.json()["status"] == "logged_out"

        # Replaying the revoked session cookie on any protected route must be rejected (401)
        assert anon_client.get("/api/v1/auth/me", cookies={"skillswap_session": raw_cookie}).status_code == 401
        assert anon_client.get("/api/v1/feed", cookies={"skillswap_session": raw_cookie}).status_code == 401
