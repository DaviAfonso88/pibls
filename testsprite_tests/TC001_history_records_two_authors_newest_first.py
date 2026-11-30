import uuid
from urllib.parse import unquote

import requests


def test_tc001_history_records_two_authors_newest_first():
    base_url = "http://localhost:8080"
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    }
    timeout = 60

    try:
        first_session = requests.Session()
        first_session.headers.update(common_headers)

        csrf_response = first_session.get(
            f"{base_url}/sanctum/csrf-cookie", timeout=timeout
        )
        assert csrf_response.status_code == 204, (
            f"Initial CSRF request failed: {csrf_response.status_code} "
            f"{csrf_response.text}"
        )
        csrf_token = first_session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "CSRF cookie was not set"
        login_response = first_session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers={"X-XSRF-TOKEN": unquote(csrf_token)},
            timeout=timeout,
        )
        assert login_response.status_code == 200, (
            f"First user login failed: {login_response.status_code} "
            f"{login_response.text}"
        )

        csrf_response = first_session.get(
            f"{base_url}/sanctum/csrf-cookie", timeout=timeout
        )
        assert csrf_response.status_code == 204, (
            f"CSRF refresh before item creation failed: {csrf_response.status_code} "
            f"{csrf_response.text}"
        )
        csrf_token = first_session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "CSRF cookie was not set before item creation"
        item_response = first_session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": f"TC001-{uuid.uuid4().hex[:12]}",
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "location": "Cantina",
                "initial_quantity": 8,
            },
            headers={"X-XSRF-TOKEN": unquote(csrf_token)},
            timeout=timeout,
        )
        assert item_response.status_code == 201, (
            f"Item creation failed: {item_response.status_code} "
            f"{item_response.text}"
        )
        item_json = item_response.json()
        item_data = item_json.get("data", item_json)
        item_id = item_data.get("id") if isinstance(item_data, dict) else None
        assert item_id is not None, f"Created item response has no ID: {item_json}"

        second_session = requests.Session()
        second_session.headers.update(common_headers)

        csrf_response = second_session.get(
            f"{base_url}/sanctum/csrf-cookie", timeout=timeout
        )
        assert csrf_response.status_code == 204, (
            f"Second session CSRF request failed: {csrf_response.status_code} "
            f"{csrf_response.text}"
        )
        csrf_token = second_session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "CSRF cookie was not set for the second session"
        login_response = second_session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado2@pibls.test",
                "password": "senha-local-123",
            },
            headers={"X-XSRF-TOKEN": unquote(csrf_token)},
            timeout=timeout,
        )
        assert login_response.status_code == 200, (
            f"Second user login failed: {login_response.status_code} "
            f"{login_response.text}"
        )

        csrf_response = second_session.get(
            f"{base_url}/sanctum/csrf-cookie", timeout=timeout
        )
        assert csrf_response.status_code == 204, (
            f"CSRF refresh before item update failed: {csrf_response.status_code} "
            f"{csrf_response.text}"
        )
        csrf_token = second_session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "CSRF cookie was not set before item update"
        update_response = second_session.patch(
            f"{base_url}/api/admin/inventory/items/{item_id}",
            json={"version": 1, "location": "Deposito"},
            headers={"X-XSRF-TOKEN": unquote(csrf_token)},
            timeout=timeout,
        )
        assert update_response.status_code == 200, (
            f"Item update failed: {update_response.status_code} "
            f"{update_response.text}"
        )

        csrf_response = second_session.get(
            f"{base_url}/sanctum/csrf-cookie", timeout=timeout
        )
        assert csrf_response.status_code == 204, (
            f"CSRF refresh before movement creation failed: "
            f"{csrf_response.status_code} {csrf_response.text}"
        )
        csrf_token = second_session.cookies.get("XSRF-TOKEN")
        assert csrf_token, "CSRF cookie was not set before movement creation"
        movement_response = second_session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "SAIDA", "quantity": 3},
            headers={"X-XSRF-TOKEN": unquote(csrf_token)},
            timeout=timeout,
        )
        assert movement_response.status_code == 201, (
            f"Movement creation failed: {movement_response.status_code} "
            f"{movement_response.text}"
        )

        history_response = second_session.get(
            f"{base_url}/api/admin/inventory/items/{item_id}/history",
            timeout=timeout,
        )
        assert history_response.status_code == 200, (
            f"Fetching item history failed: {history_response.status_code} "
            f"{history_response.text}"
        )
        history = history_response.json()
        entries = history.get("data")
        assert isinstance(entries, list), f"History data is not a list: {history}"
        assert [entry.get("kind") for entry in entries] == [
            "SAIDA",
            "ALTERACAO",
            "SALDO_INICIAL",
            "CADASTRO",
        ], f"Unexpected history order: {[entry.get('kind') for entry in entries]}"
        assert entries[0].get("actor", {}).get("name") == "Teste Almoxarifado Dois"
        assert entries[1].get("actor", {}).get("name") == "Teste Almoxarifado Dois"
        assert entries[3].get("actor", {}).get("name") == "Teste Almoxarifado"
        assert entries[0].get("balance_before") == 8
        assert entries[0].get("balance_after") == 5
        assert entries[1].get("changes", {}).get("location", {}).get("before") == "Cantina"
        assert entries[1].get("changes", {}).get("location", {}).get("after") == "Deposito"
        assert history.get("meta", {}).get("total") == 4
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc


if __name__ == "__main__":
    test_tc001_history_records_two_authors_newest_first()