import uuid
from urllib.parse import unquote

import requests


def test_history_cannot_be_changed_or_deleted_and_is_hidden_without_permission():
    base_url = "http://localhost:8080"
    timeout = 60
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    }

    def refresh_csrf(session):
        response = session.get(
            f"{base_url}/sanctum/csrf-cookie",
            timeout=timeout,
        )
        assert response.status_code == 204, (
            f"CSRF cookie request failed: {response.status_code} {response.text}"
        )
        csrf_token = session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "XSRF-TOKEN cookie was not set"
        return unquote(csrf_token)

    def sign_in(session, email):
        csrf_token = refresh_csrf(session)
        response = session.post(
            f"{base_url}/api/auth/login",
            json={"email": email, "password": "senha-local-123"},
            headers={**common_headers, "X-XSRF-TOKEN": csrf_token},
            timeout=timeout,
        )
        assert response.status_code == 200, (
            f"Login failed for {email}: {response.status_code} {response.text}"
        )

    try:
        owner_session = requests.Session()
        owner_session.headers.update(common_headers)
        sign_in(owner_session, "almoxarifado@pibls.test")

        refresh_csrf(owner_session)
        csrf_token = unquote(owner_session.cookies.get("XSRF-TOKEN"))
        create_response = owner_session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": f"TC003 history protection {uuid.uuid4().hex}",
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "location": "Cantina",
                "initial_quantity": 1,
            },
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=timeout,
        )
        assert create_response.status_code == 201, (
            f"Item creation failed: {create_response.status_code} "
            f"{create_response.text}"
        )

        created_body = create_response.json()
        item = created_body.get("data", created_body)
        item_id = item.get("id")
        assert item_id is not None, f"Item ID missing from response: {created_body}"

        history_url = f"{base_url}/api/admin/inventory/items/{item_id}/history"
        history_response = owner_session.get(history_url, timeout=timeout)
        assert history_response.status_code == 200, (
            f"Could not retrieve item history: {history_response.status_code} "
            f"{history_response.text}"
        )
        history_body = history_response.json()
        history_entries = history_body.get("data")
        assert isinstance(history_entries, list) and history_entries, (
            f"History entries missing from response: {history_body}"
        )
        entry_id = history_entries[0].get("id")
        assert entry_id is not None, (
            f"History entry ID missing from response: {history_entries[0]}"
        )

        refresh_csrf(owner_session)
        csrf_token = unquote(owner_session.cookies.get("XSRF-TOKEN"))
        delete_item_response = owner_session.delete(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=timeout,
        )

        refresh_csrf(owner_session)
        csrf_token = unquote(owner_session.cookies.get("XSRF-TOKEN"))
        delete_history_response = owner_session.delete(
            f"{history_url}/{entry_id}",
            headers={"X-XSRF-TOKEN": csrf_token},
            timeout=timeout,
        )

        assert delete_item_response.status_code in (404, 405), (
            f"Deleting an inventory item should be unavailable, got "
            f"{delete_item_response.status_code}: {delete_item_response.text}"
        )
        assert delete_history_response.status_code in (404, 405), (
            f"Deleting a history entry should be unavailable, got "
            f"{delete_history_response.status_code}: {delete_history_response.text}"
        )

        history_after_response = owner_session.get(history_url, timeout=timeout)
        assert history_after_response.status_code == 200, (
            f"Could not retrieve history after delete attempts: "
            f"{history_after_response.status_code} {history_after_response.text}"
        )
        history_after = history_after_response.json().get("data")
        assert history_after == history_entries, (
            f"History changed after delete attempts: before={history_entries}, "
            f"after={history_after}"
        )

        pastoral_session = requests.Session()
        pastoral_session.headers.update(common_headers)
        sign_in(pastoral_session, "pastoral@pibls.test")

        unauthorized_history_response = pastoral_session.get(
            history_url,
            timeout=timeout,
        )
        assert unauthorized_history_response.status_code == 403, (
            f"History should be hidden from the pastoral user, got "
            f"{unauthorized_history_response.status_code}: "
            f"{unauthorized_history_response.text}"
        )

    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc


if __name__ == "__main__":
    test_history_cannot_be_changed_or_deleted_and_is_hidden_without_permission()