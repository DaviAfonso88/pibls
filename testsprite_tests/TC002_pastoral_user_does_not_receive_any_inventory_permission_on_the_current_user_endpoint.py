import requests
from urllib.parse import unquote


def test_pastoral_user_has_no_inventory_permissions():
    base_url = "http://localhost:8080"
    timeout = 60
    session = requests.Session()
    headers = {
        "Origin": base_url,
        "Accept": "application/json",
    }

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=headers,
            timeout=timeout,
        )
        assert csrf_response.status_code == 204, (
            f"Expected CSRF cookie request to return 204, got "
            f"{csrf_response.status_code}: {csrf_response.text}"
        )

        xsrf_cookie = session.cookies.get("XSRF-TOKEN")
        assert xsrf_cookie, "The XSRF-TOKEN cookie was not set"
        headers["X-XSRF-TOKEN"] = unquote(xsrf_cookie)

        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "pastoral@pibls.test",
                "password": "senha-local-123",
            },
            headers=headers,
            timeout=timeout,
        )
        assert login_response.status_code == 200, (
            f"Expected login to return 200, got "
            f"{login_response.status_code}: {login_response.text}"
        )

        me_response = session.get(
            f"{base_url}/api/auth/me",
            headers=headers,
            timeout=timeout,
        )
        assert me_response.status_code == 200, (
            f"Expected current-user endpoint to return 200, got "
            f"{me_response.status_code}: {me_response.text}"
        )

        response_data = me_response.json()
        assert isinstance(response_data, dict), "Expected a JSON object response"
        user_data = response_data.get("data")
        assert isinstance(user_data, dict), "Expected a data object in the response"

        permissions = user_data.get("permissions")
        assert isinstance(permissions, list), "Expected permissions to be a list"
        assert "estoque.read" not in permissions, (
            "Pastoral user must not have the estoque.read permission"
        )
        assert "estoque.write" not in permissions, (
            "Pastoral user must not have the estoque.write permission"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_pastoral_user_has_no_inventory_permissions()