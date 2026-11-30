import requests
import secrets
import unicodedata


def test_storeroom_user_creates_item_and_finds_it_searching_without_accents():
    base_url = "http://localhost:8080"
    session = requests.Session()
    common_headers = {
        "Origin": base_url,
        "Referer": f"{base_url}/",
        "Accept": "application/json",
    }

    try:
        csrf_response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=common_headers,
            timeout=60,
        )
        assert csrf_response.status_code == 204, (
            f"Expected CSRF cookie response 204, got {csrf_response.status_code}: "
            f"{csrf_response.text}"
        )

        def headers_with_csrf():
            token = session.cookies.get("XSRF-TOKEN")
            assert token, "XSRF-TOKEN cookie was not set"
            from urllib.parse import unquote

            return {
                **common_headers,
                "X-XSRF-TOKEN": unquote(token),
            }

        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers=headers_with_csrf(),
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Expected login response 200, got {login_response.status_code}: "
            f"{login_response.text}"
        )

        suffix = secrets.token_hex(4)
        item_name = f"TS Bacia plástica {suffix}"
        search_name = (
            unicodedata.normalize("NFKD", item_name)
            .encode("ascii", "ignore")
            .decode("ascii")
        )

        create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 5,
            },
            headers=headers_with_csrf(),
            timeout=60,
        )
        assert create_response.status_code == 201, (
            f"Expected item creation response 201, got {create_response.status_code}: "
            f"{create_response.text}"
        )

        created_payload = create_response.json()
        assert "data" in created_payload, "Item creation response is missing data"
        created_item = created_payload["data"]
        assert created_item.get("quantity") == 5, (
            f"Expected created item quantity 5, got {created_item.get('quantity')}"
        )
        assert created_item.get("version") == 1, (
            f"Expected created item version 1, got {created_item.get('version')}"
        )

        search_response = session.get(
            f"{base_url}/api/admin/inventory/items",
            params={"q": search_name},
            headers=headers_with_csrf(),
            timeout=60,
        )
        assert search_response.status_code == 200, (
            f"Expected item search response 200, got {search_response.status_code}: "
            f"{search_response.text}"
        )

        search_payload = search_response.json()
        assert "data" in search_payload, "Item search response is missing data"
        search_data = search_payload["data"]
        candidates = search_data if isinstance(search_data, list) else [search_data]
        created_id = created_item.get("id")
        assert any(
            isinstance(item, dict)
            and (
                (created_id is not None and item.get("id") == created_id)
                or item.get("name") == item_name
            )
            for item in candidates
        ), f"Created item {item_name!r} was not found searching for {search_name!r}"
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_storeroom_user_creates_item_and_finds_it_searching_without_accents()