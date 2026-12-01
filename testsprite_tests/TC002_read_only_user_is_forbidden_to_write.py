import uuid
from urllib.parse import unquote

import requests


def test_read_only_user_is_forbidden_to_write():
    base_url = "http://localhost:8080"
    session = requests.Session()
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    }

    def csrf_headers():
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 204, (
            f"Expected CSRF cookie endpoint to return 204, got "
            f"{response.status_code}: {response.text}"
        )
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "XSRF-TOKEN cookie was not set"
        headers = dict(common_headers)
        headers["X-XSRF-TOKEN"] = unquote(token)
        return headers

    def assert_forbidden(response, action):
        assert response.status_code == 403, (
            f"{action} should return 403, got "
            f"{response.status_code}: {response.text}"
        )
        try:
            body = response.json()
        except ValueError as exc:
            raise AssertionError(f"{action} response was not JSON") from exc
        assert body.get("error", {}).get("code") == "FORBIDDEN", (
            f"{action} should return error.code FORBIDDEN, got {body}"
        )

    try:
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "consulta-estoque@pibls.test",
                "password": "senha-local-123",
            },
            headers=csrf_headers(),
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Login failed with {login_response.status_code}: "
            f"{login_response.text}"
        )

        list_response = session.get(
            f"{base_url}/api/admin/inventory/items",
            headers=common_headers,
            timeout=60,
        )
        assert list_response.status_code == 200, (
            f"Could not get inventory items: {list_response.status_code}: "
            f"{list_response.text}"
        )
        list_body = list_response.json()
        items = list_body if isinstance(list_body, list) else list_body.get("data", [])
        assert items, f"Inventory list is empty or has an unexpected shape: {list_body}"

        item = items[0]
        item_id = item.get("id")
        assert item_id is not None, f"First inventory item has no id: {item}"

        original_quantity = item.get("quantity")
        if original_quantity is None:
            original_quantity = item.get("current_quantity")
        assert original_quantity is not None, (
            f"First inventory item has no quantity: {item}"
        )

        create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": f"Read-only test {uuid.uuid4()}",
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 1,
            },
            headers=csrf_headers(),
            timeout=60,
        )
        assert_forbidden(create_response, "Creating an inventory item")

        update_response = session.patch(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            json={"version": 1, "location": "X"},
            headers=csrf_headers(),
            timeout=60,
        )
        assert_forbidden(update_response, "Updating an inventory item")

        movement_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "ENTRADA", "quantity": 1},
            headers=csrf_headers(),
            timeout=60,
        )
        assert_forbidden(movement_response, "Creating an inventory movement")

        deactivate_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/deactivate",
            headers=csrf_headers(),
            timeout=60,
        )
        assert_forbidden(deactivate_response, "Deactivating an inventory item")

        reactivate_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/reactivate",
            headers=csrf_headers(),
            timeout=60,
        )
        assert_forbidden(reactivate_response, "Reactivating an inventory item")

        item_response = session.get(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            headers=common_headers,
            timeout=60,
        )
        assert item_response.status_code == 200, (
            f"Could not retrieve inventory item: {item_response.status_code}: "
            f"{item_response.text}"
        )
        item_body = item_response.json()
        current_item = item_body.get("data", item_body)
        final_quantity = current_item.get("quantity")
        if final_quantity is None:
            final_quantity = current_item.get("current_quantity")
        assert final_quantity == original_quantity, (
            f"Expected quantity to remain {original_quantity}, got {final_quantity}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc


if __name__ == "__main__":
    test_read_only_user_is_forbidden_to_write()