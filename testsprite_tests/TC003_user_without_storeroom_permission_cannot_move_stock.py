import uuid
from urllib.parse import unquote

import requests


def test_user_without_storeroom_permission_cannot_move_stock():
    base_url = "http://localhost:8080"
    timeout = 60
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": base_url,
    }

    almox_session = requests.Session()
    pastoral_session = requests.Session()
    almox_session.headers.update(common_headers)
    pastoral_session.headers.update(common_headers)

    def refresh_csrf(session):
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            timeout=timeout,
        )
        assert response.status_code == 204, (
            f"CSRF cookie request failed: {response.status_code} {response.text}"
        )
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "XSRF-TOKEN cookie was not set"
        return unquote(token)

    def sign_in(session, email):
        token = refresh_csrf(session)
        response = session.post(
            f"{base_url}/api/auth/login",
            json={"email": email, "password": "senha-local-123"},
            headers={"X-XSRF-TOKEN": token},
            timeout=timeout,
        )
        assert response.status_code == 200, (
            f"Login failed for {email}: {response.status_code} {response.text}"
        )

    try:
        sign_in(almox_session, "almoxarifado@pibls.test")

        item_payload = {
            "name": f"TC003-permission-{uuid.uuid4().hex}",
            "category": "COPA_COZINHA",
            "kind": "CONSUMO",
            "unit": "UNIDADE",
            "initial_quantity": 1,
        }
        token = refresh_csrf(almox_session)
        create_response = almox_session.post(
            f"{base_url}/api/admin/inventory/items",
            json=item_payload,
            headers={"X-XSRF-TOKEN": token},
            timeout=timeout,
        )
        assert create_response.status_code == 201, (
            f"Item creation failed: {create_response.status_code} "
            f"{create_response.text}"
        )

        create_body = create_response.json()
        data = create_body.get("data", {})
        item = data.get("item", data)
        item_id = item.get("id") if isinstance(item, dict) else None
        assert item_id is not None, f"Created item ID missing: {create_body}"

        sign_in(pastoral_session, "pastoral@pibls.test")

        token = refresh_csrf(pastoral_session)
        movement_response = pastoral_session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "ENTRADA", "quantity": 1},
            headers={"X-XSRF-TOKEN": token},
            timeout=timeout,
        )
        assert movement_response.status_code == 403, (
            f"Expected 403 for user without storeroom permission, got "
            f"{movement_response.status_code}: {movement_response.text}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        almox_session.close()
        pastoral_session.close()


if __name__ == "__main__":
    test_user_without_storeroom_permission_cannot_move_stock()