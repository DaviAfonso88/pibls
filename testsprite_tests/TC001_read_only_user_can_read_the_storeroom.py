import requests
from urllib.parse import unquote


def test_read_only_user_can_read_the_storeroom():
    base_url = "http://localhost:8080"
    session = requests.Session()
    session.headers.update({
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    })

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            timeout=60,
        )
        assert csrf_response.status_code == 204, (
            f"Expected CSRF cookie response 204, got {csrf_response.status_code}: "
            f"{csrf_response.text}"
        )

        xsrf_token = session.cookies.get("XSRF-TOKEN")
        assert xsrf_token, "The CSRF response did not set an XSRF-TOKEN cookie"

        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "consulta-estoque@pibls.test",
                "password": "senha-local-123",
            },
            headers={"X-XSRF-TOKEN": unquote(xsrf_token)},
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Expected login response 200, got {login_response.status_code}: "
            f"{login_response.text}"
        )

        list_response = session.get(
            f"{base_url}/api/admin/inventory/items",
            timeout=60,
        )
        assert list_response.status_code == 200, (
            f"Expected inventory list response 200, got {list_response.status_code}: "
            f"{list_response.text}"
        )

        list_payload = list_response.json()
        assert isinstance(list_payload, dict) and "data" in list_payload, (
            f"Expected inventory list response to contain data, got: {list_payload}"
        )

        items = list_payload["data"]
        assert isinstance(items, list) and items, (
            f"Expected at least one inventory item, got: {items}"
        )

        item_id = items[0].get("id")
        assert item_id is not None, f"The first inventory item has no id: {items[0]}"

        item_response = session.get(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            timeout=60,
        )
        assert item_response.status_code == 200, (
            f"Expected inventory item response 200, got {item_response.status_code}: "
            f"{item_response.text}"
        )

        history_response = session.get(
            f"{base_url}/api/admin/inventory/items/{item_id}/history",
            timeout=60,
        )
        assert history_response.status_code == 200, (
            f"Expected inventory item history response 200, got "
            f"{history_response.status_code}: {history_response.text}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc


if __name__ == "__main__":
    test_read_only_user_can_read_the_storeroom()