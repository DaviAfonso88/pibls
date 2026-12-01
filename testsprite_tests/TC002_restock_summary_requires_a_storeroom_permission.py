import requests
from urllib.parse import unquote


def test_restock_summary_requires_storeroom_permission():
    base_url = "http://localhost:8080"
    session = requests.Session()
    headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    }

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=headers,
            timeout=60,
        )
        assert csrf_response.status_code == 204, (
            f"Expected CSRF cookie response 204, got {csrf_response.status_code}: "
            f"{csrf_response.text}"
        )

        xsrf_token = session.cookies.get("XSRF-TOKEN")
        assert xsrf_token, "CSRF cookie XSRF-TOKEN was not set"

        login_headers = {
            **headers,
            "X-XSRF-TOKEN": unquote(xsrf_token),
            "Content-Type": "application/json",
        }
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "pastoral@pibls.test",
                "password": "senha-local-123",
            },
            headers=login_headers,
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Expected login response 200, got {login_response.status_code}: "
            f"{login_response.text}"
        )

        summary_response = session.get(
            f"{base_url}/api/admin/inventory/summary",
            headers=headers,
            timeout=60,
        )
        assert summary_response.status_code == 403, (
            f"Expected summary response 403, got {summary_response.status_code}: "
            f"{summary_response.text}"
        )
        try:
            summary_body = summary_response.json()
        except ValueError as exc:
            raise AssertionError("Summary 403 response was not valid JSON") from exc
        assert summary_body.get("error", {}).get("code") == "FORBIDDEN", (
            f"Expected summary error.code FORBIDDEN, got {summary_body}"
        )

        items_response = session.get(
            f"{base_url}/api/admin/inventory/items",
            params={"below_minimum": 1},
            headers=headers,
            timeout=60,
        )
        assert items_response.status_code == 403, (
            f"Expected items response 403, got {items_response.status_code}: "
            f"{items_response.text}"
        )
        try:
            items_body = items_response.json()
        except ValueError as exc:
            raise AssertionError("Items 403 response was not valid JSON") from exc
        assert items_body.get("error", {}).get("code") == "FORBIDDEN", (
            f"Expected items error.code FORBIDDEN, got {items_body}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"API request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_restock_summary_requires_storeroom_permission()