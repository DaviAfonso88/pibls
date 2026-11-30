import uuid
from urllib.parse import unquote

import requests


def test_insufficient_stock_and_adjustment_rules():
    base_url = "http://localhost:8080"
    origin = base_url
    session = requests.Session()
    common_headers = {
        "Accept": "application/json",
        "Origin": origin,
        "Referer": f"{origin}/",
    }

    def refresh_csrf_token():
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 204, (
            f"Expected CSRF cookie endpoint to return 204; got "
            f"{response.status_code}: {response.text}"
        )
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "XSRF-TOKEN cookie was not set"
        return unquote(token)

    def post_json(path, payload):
        token = refresh_csrf_token()
        headers = {
            **common_headers,
            "X-XSRF-TOKEN": token,
        }
        return session.post(
            f"{base_url}{path}",
            json=payload,
            headers=headers,
            timeout=60,
        )

    try:
        login_response = post_json(
            "/api/auth/login",
            {
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
        )
        assert login_response.status_code == 200, (
            f"Login failed with {login_response.status_code}: "
            f"{login_response.text}"
        )

        item_response = post_json(
            "/api/admin/inventory/items",
            {
                "name": f"TC002 item {uuid.uuid4().hex}",
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 4,
            },
        )
        assert item_response.status_code == 201, (
            f"Item creation failed with {item_response.status_code}: "
            f"{item_response.text}"
        )

        item_body = item_response.json()
        data = item_body.get("data", {})
        item = data.get("item", data) if isinstance(data, dict) else {}
        item_id = item.get("id") if isinstance(item, dict) else None
        if item_id is None and isinstance(data, dict):
            item_id = data.get("id")
        assert item_id is not None, f"Item ID missing from response: {item_body}"

        movements_path = f"/api/admin/inventory/items/{item_id}/movements"

        insufficient_stock_response = post_json(
            movements_path,
            {"type": "SAIDA", "quantity": 100},
        )
        assert insufficient_stock_response.status_code == 409, (
            f"Expected insufficient stock response 409; got "
            f"{insufficient_stock_response.status_code}: "
            f"{insufficient_stock_response.text}"
        )
        insufficient_stock_body = insufficient_stock_response.json()
        assert insufficient_stock_body.get("error", {}).get("code") == (
            "INSUFFICIENT_STOCK"
        ), f"Unexpected insufficient stock error: {insufficient_stock_body}"

        nothing_to_adjust_response = post_json(
            movements_path,
            {
                "type": "AJUSTE",
                "counted_quantity": 4,
                "note": "Inventario",
            },
        )
        assert nothing_to_adjust_response.status_code == 409, (
            f"Expected no-op adjustment response 409; got "
            f"{nothing_to_adjust_response.status_code}: "
            f"{nothing_to_adjust_response.text}"
        )
        nothing_to_adjust_body = nothing_to_adjust_response.json()
        assert nothing_to_adjust_body.get("error", {}).get("code") == (
            "NOTHING_TO_ADJUST"
        ), f"Unexpected no-op adjustment error: {nothing_to_adjust_body}"

        missing_note_response = post_json(
            movements_path,
            {
                "type": "AJUSTE",
                "counted_quantity": 2,
            },
        )
        assert missing_note_response.status_code == 422, (
            f"Expected adjustment without note response 422; got "
            f"{missing_note_response.status_code}: {missing_note_response.text}"
        )

        adjustment_response = post_json(
            movements_path,
            {
                "type": "AJUSTE",
                "counted_quantity": 2,
                "note": "Inventario",
            },
        )
        assert adjustment_response.status_code == 201, (
            f"Adjustment failed with {adjustment_response.status_code}: "
            f"{adjustment_response.text}"
        )
        adjustment_body = adjustment_response.json()
        result = adjustment_body.get("data", {})
        assert result.get("entry", {}).get("quantity_delta") == -2, (
            f"Expected adjustment quantity_delta -2: {adjustment_body}"
        )
        assert result.get("item", {}).get("quantity") == 2, (
            f"Expected item quantity 2 after adjustment: {adjustment_body}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_insufficient_stock_and_adjustment_rules()