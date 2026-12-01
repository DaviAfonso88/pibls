import requests
from urllib.parse import unquote


def test_tc001_storeroom_user_inventory_permissions():
    base_url = "http://localhost:8080"

    with requests.Session() as session:
        session.headers.update({
            "Origin": base_url,
            "Accept": "application/json",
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

            xsrf_cookie = session.cookies.get("XSRF-TOKEN")
            assert xsrf_cookie, "CSRF response did not set the XSRF-TOKEN cookie"
            session.headers["X-XSRF-TOKEN"] = unquote(xsrf_cookie)

            login_response = session.post(
                f"{base_url}/api/auth/login",
                json={
                    "email": "almoxarifado@pibls.test",
                    "password": "senha-local-123",
                },
                timeout=60,
            )
            assert login_response.status_code == 200, (
                f"Expected login response 200, got {login_response.status_code}: "
                f"{login_response.text}"
            )

            me_response = session.get(
                f"{base_url}/api/auth/me",
                timeout=60,
            )
            assert me_response.status_code == 200, (
                f"Expected current-user response 200, got {me_response.status_code}: "
                f"{me_response.text}"
            )

        except requests.RequestException as exc:
            raise AssertionError(f"HTTP request failed: {exc}") from exc

        try:
            payload = me_response.json()
        except ValueError as exc:
            raise AssertionError("Current-user response was not valid JSON") from exc

        assert isinstance(payload, dict), "Current-user response must be a JSON object"
        data = payload.get("data")
        assert isinstance(data, dict), "Current-user response must contain a data object"

        roles = data.get("roles")
        permissions = data.get("permissions")
        assert isinstance(roles, list), "Current-user data must contain a roles list"
        assert isinstance(permissions, list), (
            "Current-user data must contain a permissions list"
        )
        assert "ALMOXARIFADO" in roles, (
            f"Expected ALMOXARIFADO in roles, got {roles}"
        )
        assert "estoque.read" in permissions, (
            f"Expected estoque.read in permissions, got {permissions}"
        )
        assert "estoque.write" in permissions, (
            f"Expected estoque.write in permissions, got {permissions}"
        )


if __name__ == "__main__":
    test_tc001_storeroom_user_inventory_permissions()