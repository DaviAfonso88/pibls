import uuid
from urllib.parse import unquote

import requests


def test_entry_and_withdrawal_change_balance_and_record_actor():
    base_url = "http://localhost:8080"
    session = requests.Session()
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": base_url,
    }

    def csrf_headers():
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 204, (
            f"Failed to obtain CSRF cookie: {response.status_code} {response.text}"
        )

        xsrf_token = session.cookies.get("XSRF-TOKEN")
        assert xsrf_token, "CSRF endpoint did not set the XSRF-TOKEN cookie"

        headers = dict(common_headers)
        headers["X-XSRF-TOKEN"] = unquote(xsrf_token)
        return headers

    try:
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers=csrf_headers(),
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Login failed: {login_response.status_code} {login_response.text}"
        )

        item_name = f"TC001-{uuid.uuid4().hex}"
        item_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 10,
            },
            headers=csrf_headers(),
            timeout=60,
        )
        assert item_response.status_code == 201, (
            f"Item creation failed: {item_response.status_code} {item_response.text}"
        )

        item_payload = item_response.json()
        item_data = item_payload.get("data", {})
        item = item_data.get("item", item_data)
        item_id = item.get("id")
        assert item_id is not None, f"Item ID missing from response: {item_payload}"

        entry_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "ENTRADA", "quantity": 5},
            headers=csrf_headers(),
            timeout=60,
        )
        assert entry_response.status_code == 201, (
            f"Entry movement failed: {entry_response.status_code} "
            f"{entry_response.text}"
        )

        entry_payload = entry_response.json()
        entry_data = entry_payload["data"]
        assert entry_data["entry"]["balance_before"] == 10
        assert entry_data["entry"]["balance_after"] == 15
        assert entry_data["item"]["quantity"] == 15
        assert entry_data["item"]["version"] == 1

        withdrawal_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={
                "type": "SAIDA",
                "quantity": 3,
                "note": "Culto de domingo",
            },
            headers=csrf_headers(),
            timeout=60,
        )
        assert withdrawal_response.status_code == 201, (
            f"Withdrawal movement failed: {withdrawal_response.status_code} "
            f"{withdrawal_response.text}"
        )

        withdrawal_payload = withdrawal_response.json()
        withdrawal_data = withdrawal_payload["data"]
        assert withdrawal_data["entry"]["quantity_delta"] == -3
        assert withdrawal_data["item"]["quantity"] == 12
        actor = withdrawal_data["entry"]["actor"]
        assert isinstance(actor, dict) and actor.get("name"), (
            f"Movement actor name is missing: {actor}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"API request failed: {exc}") from exc


if __name__ == "__main__":
    test_entry_and_withdrawal_change_balance_and_record_actor()