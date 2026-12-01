import secrets
import string
from urllib.parse import unquote

import requests


def test_duplicate_item_name_and_deactivation_with_stock_are_refused():
    base_url = "http://localhost:8080"
    session = requests.Session()
    timeout = 60
    created_item_ids = []

    def headers():
        request_headers = {
            "Origin": base_url,
            "Referer": f"{base_url}/",
            "Accept": "application/json",
        }
        xsrf_token = session.cookies.get("XSRF-TOKEN")
        if xsrf_token:
            request_headers["X-XSRF-TOKEN"] = unquote(xsrf_token)
        return request_headers

    def unique_name():
        suffix = "".join(
            secrets.choice(string.ascii_letters + string.digits) for _ in range(8)
        )
        return f"TS Bacia plástica {suffix}"

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers={
                "Origin": base_url,
                "Referer": f"{base_url}/",
                "Accept": "application/json",
            },
            timeout=timeout,
        )
        assert csrf_response.status_code == 204, (
            f"Expected CSRF setup to return 204, got {csrf_response.status_code}: "
            f"{csrf_response.text}"
        )

        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers=headers(),
            timeout=timeout,
        )
        assert login_response.status_code == 200, (
            f"Login failed with {login_response.status_code}: {login_response.text}"
        )

        first_name = unique_name()
        item_body = {
            "name": first_name,
            "category": "COPA_COZINHA",
            "kind": "CONSUMO",
            "unit": "UNIDADE",
            "initial_quantity": 3,
        }
        create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json=item_body,
            headers=headers(),
            timeout=timeout,
        )
        assert create_response.status_code == 201, (
            f"Item creation failed with {create_response.status_code}: "
            f"{create_response.text}"
        )
        first_item = create_response.json()["data"]
        first_item_id = first_item["id"]
        created_item_ids.append(first_item_id)

        duplicate_body = {
            **item_body,
            "name": first_name.upper(),
        }
        duplicate_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json=duplicate_body,
            headers=headers(),
            timeout=timeout,
        )
        assert duplicate_response.status_code == 409, (
            f"Expected duplicate item response 409, got "
            f"{duplicate_response.status_code}: {duplicate_response.text}"
        )
        duplicate_error = duplicate_response.json().get("error", {})
        assert duplicate_error.get("code") == "DUPLICATE_ITEM_NAME", (
            f"Expected DUPLICATE_ITEM_NAME, got {duplicate_error}"
        )

        deactivate_stock_response = session.post(
            f"{base_url}/api/admin/inventory/items/{first_item_id}/deactivate",
            headers=headers(),
            timeout=timeout,
        )
        assert deactivate_stock_response.status_code == 409, (
            f"Expected deactivation with stock response 409, got "
            f"{deactivate_stock_response.status_code}: "
            f"{deactivate_stock_response.text}"
        )
        stock_error = deactivate_stock_response.json().get("error", {})
        assert stock_error.get("code") == "ITEM_HAS_STOCK", (
            f"Expected ITEM_HAS_STOCK, got {stock_error}"
        )

        second_body = {
            "name": unique_name(),
            "category": "COPA_COZINHA",
            "kind": "CONSUMO",
            "unit": "UNIDADE",
            "initial_quantity": 0,
        }
        second_create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json=second_body,
            headers=headers(),
            timeout=timeout,
        )
        assert second_create_response.status_code == 201, (
            f"Second item creation failed with "
            f"{second_create_response.status_code}: {second_create_response.text}"
        )
        second_item = second_create_response.json()["data"]
        second_item_id = second_item["id"]
        created_item_ids.append(second_item_id)

        deactivate_empty_response = session.post(
            f"{base_url}/api/admin/inventory/items/{second_item_id}/deactivate",
            headers=headers(),
            timeout=timeout,
        )
        assert deactivate_empty_response.status_code == 200, (
            f"Expected empty item deactivation response 200, got "
            f"{deactivate_empty_response.status_code}: "
            f"{deactivate_empty_response.text}"
        )
        deactivated_item = deactivate_empty_response.json()["data"]
        assert deactivated_item.get("is_active") is False, (
            f"Expected data.is_active to be false, got {deactivated_item}"
        )

    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        for item_id in reversed(created_item_ids):
            try:
                session.delete(
                    f"{base_url}/api/admin/inventory/items/{item_id}",
                    headers=headers(),
                    timeout=timeout,
                )
            except requests.RequestException:
                pass
        session.close()


if __name__ == "__main__":
    test_duplicate_item_name_and_deactivation_with_stock_are_refused()