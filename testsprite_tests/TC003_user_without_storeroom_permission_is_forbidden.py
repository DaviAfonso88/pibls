import secrets
from urllib.parse import unquote

import requests


def test_user_without_storeroom_permission_is_forbidden():
    base_url = "http://localhost:8080"
    session = requests.Session()
    base_headers = {
        "Origin": base_url,
        "Referer": f"{base_url}/",
        "Accept": "application/json",
    }

    def csrf_headers():
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "XSRF-TOKEN cookie was not set"
        return {
            **base_headers,
            "X-XSRF-TOKEN": unquote(token),
        }

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=base_headers,
            timeout=60,
        )
        assert csrf_response.status_code == 204

        login_response = session.post(
            f"{base_url}/api/auth/login",
            headers=csrf_headers(),
            json={
                "email": "pastoral@pibls.test",
                "password": "senha-local-123",
            },
            timeout=60,
        )
        assert login_response.status_code == 200

        item_body = {
            "name": f"TS Bacia plástica {secrets.token_hex(4)}",
            "category": "COPA_COZINHA",
            "kind": "CONSUMO",
            "unit": "UNIDADE",
            "initial_quantity": 1,
        }

        get_response = session.get(
            f"{base_url}/api/admin/inventory/items",
            headers=csrf_headers(),
            timeout=60,
        )
        post_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            headers=csrf_headers(),
            json=item_body,
            timeout=60,
        )

        assert get_response.status_code == 403
        assert post_response.status_code == 403
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_user_without_storeroom_permission_is_forbidden()