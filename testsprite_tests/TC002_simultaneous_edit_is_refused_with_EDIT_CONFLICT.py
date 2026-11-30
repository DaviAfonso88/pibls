import uuid
from urllib.parse import unquote

import requests


def test_simultaneous_edit_is_refused_with_edit_conflict():
    base_url = "http://localhost:8080"
    session = requests.Session()
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": base_url,
    }

    def refresh_csrf_token():
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 204, (
            f"Expected CSRF cookie response 204, got {response.status_code}: "
            f"{response.text}"
        )
        token = session.cookies.get("XSRF-TOKEN")
        assert token, "XSRF-TOKEN cookie was not set"
        return unquote(token)

    try:
        login_token = refresh_csrf_token()
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers={**common_headers, "X-XSRF-TOKEN": login_token},
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Login failed with {login_response.status_code}: {login_response.text}"
        )

        item_name = f"TC002 simultaneous edit {uuid.uuid4().hex}"
        create_token = refresh_csrf_token()
        create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "location": "Cantina",
                "initial_quantity": 1,
            },
            headers={**common_headers, "X-XSRF-TOKEN": create_token},
            timeout=60,
        )
        assert create_response.status_code in (200, 201), (
            f"Item creation failed with {create_response.status_code}: "
            f"{create_response.text}"
        )

        create_body = create_response.json()
        item_data = create_body.get("data", create_body)
        item_id = item_data.get("id")
        assert item_id is not None, f"Created item response has no ID: {create_body}"

        first_edit_token = refresh_csrf_token()
        first_edit_response = session.patch(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            json={"version": 1, "location": "Primeiro"},
            headers={**common_headers, "X-XSRF-TOKEN": first_edit_token},
            timeout=60,
        )
        assert first_edit_response.status_code == 200, (
            f"First edit failed with {first_edit_response.status_code}: "
            f"{first_edit_response.text}"
        )
        first_edit_body = first_edit_response.json()
        first_edit_data = first_edit_body.get("data", first_edit_body)
        assert first_edit_data.get("version") == 2, (
            f"Expected version 2 after first edit, got {first_edit_data}"
        )

        second_edit_token = refresh_csrf_token()
        second_edit_response = session.patch(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            json={"version": 1, "location": "Segundo"},
            headers={**common_headers, "X-XSRF-TOKEN": second_edit_token},
            timeout=60,
        )
        assert second_edit_response.status_code == 409, (
            f"Expected edit conflict status 409, got "
            f"{second_edit_response.status_code}: {second_edit_response.text}"
        )
        conflict_body = second_edit_response.json()
        assert conflict_body.get("error", {}).get("code") == "EDIT_CONFLICT", (
            f"Expected error code EDIT_CONFLICT, got {conflict_body}"
        )

        get_response = session.get(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            headers=common_headers,
            timeout=60,
        )
        assert get_response.status_code == 200, (
            f"Fetching item failed with {get_response.status_code}: "
            f"{get_response.text}"
        )
        get_body = get_response.json()
        final_item_data = get_body.get("data", get_body)
        assert final_item_data.get("location") == "Primeiro", (
            f"Expected location to remain 'Primeiro', got {final_item_data}"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc
    finally:
        session.close()


if __name__ == "__main__":
    test_simultaneous_edit_is_refused_with_edit_conflict()