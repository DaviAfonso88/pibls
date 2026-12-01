import uuid
from urllib.parse import unquote

import requests


def test_movements_are_listed_and_filtered():
    base_url = "http://localhost:8080"
    session = requests.Session()
    session.headers.update(
        {
            "Accept": "application/json",
            "Origin": base_url,
            "Referer": base_url,
        }
    )

    def refresh_csrf_token():
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            timeout=60,
        )
        assert response.status_code == 204, (
            f"CSRF cookie request failed: {response.status_code} {response.text}"
        )
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "The XSRF-TOKEN cookie was not set"
        return unquote(token)

    try:
        csrf_token = refresh_csrf_token()
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Login failed: {login_response.status_code} {login_response.text}"
        )

        item_name = f"Teste movimentos {uuid.uuid4().hex}"
        csrf_token = refresh_csrf_token()
        item_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 5,
            },
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=60,
        )
        assert item_response.status_code in (200, 201), (
            f"Item creation failed: {item_response.status_code} {item_response.text}"
        )

        item_payload = item_response.json()
        item = item_payload.get("data", item_payload)
        item_id = item.get("id")
        assert item_id is not None, f"Item ID missing from response: {item_payload}"

        csrf_token = refresh_csrf_token()
        movement_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "SAIDA", "quantity": 2, "note": "Teste"},
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=60,
        )
        assert movement_response.status_code in (200, 201), (
            f"Movement creation failed: {movement_response.status_code} "
            f"{movement_response.text}"
        )

        list_response = session.get(
            f"{base_url}/api/admin/inventory/movements",
            params={"item_id": item_id},
            timeout=60,
        )
        assert list_response.status_code == 200, (
            f"Movement listing failed: {list_response.status_code} "
            f"{list_response.text}"
        )
        listing = list_response.json()
        rows = listing.get("data")
        assert isinstance(rows, list), f"Expected data to be a list: {listing}"
        assert len(rows) == 2, f"Expected exactly 2 movements, got {len(rows)}"

        assert rows[0].get("kind") == "SAIDA", rows[0]
        assert rows[0].get("quantity_delta") == -2, rows[0]
        assert rows[0].get("balance_after") == 3, rows[0]
        assert str(rows[0].get("item", {}).get("id")) == str(item_id), rows[0]
        assert rows[1].get("kind") == "SALDO_INICIAL", rows[1]

        meta = listing.get("meta")
        assert isinstance(meta, dict), f"Expected meta object: {listing}"
        assert meta.get("actors"), f"Expected non-empty meta.actors: {meta}"

        filtered_response = session.get(
            f"{base_url}/api/admin/inventory/movements",
            params={"item_id": item_id, "type": "SAIDA"},
            timeout=60,
        )
        assert filtered_response.status_code == 200, (
            f"Filtered movement listing failed: {filtered_response.status_code} "
            f"{filtered_response.text}"
        )
        filtered_rows = filtered_response.json().get("data")
        assert isinstance(filtered_rows, list), (
            f"Expected filtered data to be a list: {filtered_response.text}"
        )
        assert len(filtered_rows) == 1, (
            f"Expected exactly 1 filtered movement, got {len(filtered_rows)}"
        )
        assert filtered_rows[0].get("kind") == "SAIDA", filtered_rows[0]

        invalid_range_response = session.get(
            f"{base_url}/api/admin/inventory/movements",
            params={"from": "2026-11-10", "to": "2026-11-09"},
            timeout=60,
        )
        assert invalid_range_response.status_code == 422, (
            f"Expected 422 for an invalid date range, got "
            f"{invalid_range_response.status_code}: {invalid_range_response.text}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_movements_are_listed_and_filtered()