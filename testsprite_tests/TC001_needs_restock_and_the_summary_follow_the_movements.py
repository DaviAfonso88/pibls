import random
import string
from urllib.parse import unquote

import requests


def test_needs_restock_and_summary_follow_movements():
    base_url = "http://localhost:8080"
    session = requests.Session()
    common_headers = {
        "Accept": "application/json",
        "Origin": base_url,
        "Referer": f"{base_url}/",
    }

    def refresh_csrf_and_get_headers():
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
        headers = dict(common_headers)
        headers["X-XSRF-TOKEN"] = unquote(token)
        return headers

    def response_json(response):
        try:
            return response.json()
        except ValueError as exc:
            raise AssertionError(
                f"Expected a JSON response, got: {response.text}"
            ) from exc

    def response_data(payload):
        return payload.get("data", payload) if isinstance(payload, dict) else payload

    def summary_count():
        response = session.get(
            f"{base_url}/api/admin/inventory/summary",
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 200, (
            f"Expected summary response 200, got {response.status_code}: "
            f"{response.text}"
        )
        data = response_data(response_json(response))
        assert isinstance(data, dict), f"Unexpected summary response: {data}"
        assert "below_minimum_count" in data, (
            f"below_minimum_count missing from summary: {data}"
        )
        return data["below_minimum_count"]

    def filtered_items(name):
        response = session.get(
            f"{base_url}/api/admin/inventory/items",
            params={"below_minimum": 1, "q": name},
            headers=common_headers,
            timeout=60,
        )
        assert response.status_code == 200, (
            f"Expected filtered items response 200, got {response.status_code}: "
            f"{response.text}"
        )
        data = response_data(response_json(response))
        if isinstance(data, dict) and "items" in data:
            data = data["items"]
        assert isinstance(data, list), f"Unexpected items response: {data}"
        return data

    try:
        login_response = session.post(
            f"{base_url}/api/auth/login",
            json={
                "email": "almoxarifado@pibls.test",
                "password": "senha-local-123",
            },
            headers=refresh_csrf_and_get_headers(),
            timeout=60,
        )
        assert login_response.status_code == 200, (
            f"Expected login response 200, got {login_response.status_code}: "
            f"{login_response.text}"
        )

        initial_count = summary_count()
        suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=10))
        item_name = f"tc001-restock-{suffix}"

        create_response = session.post(
            f"{base_url}/api/admin/inventory/items",
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 6,
                "minimum_quantity": 4,
            },
            headers=refresh_csrf_and_get_headers(),
            timeout=60,
        )
        assert create_response.status_code == 201, (
            f"Expected item creation response 201, got {create_response.status_code}: "
            f"{create_response.text}"
        )
        created_data = response_data(response_json(create_response))
        assert created_data.get("needs_restock") is False, (
            f"New item should not need restocking: {created_data}"
        )
        item_id = created_data.get("id")
        assert item_id is not None, f"Created item ID missing: {created_data}"

        outgoing_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "SAIDA", "quantity": 2},
            headers=refresh_csrf_and_get_headers(),
            timeout=60,
        )
        assert outgoing_response.status_code == 201, (
            f"Expected outgoing movement response 201, got "
            f"{outgoing_response.status_code}: {outgoing_response.text}"
        )
        outgoing_data = response_data(response_json(outgoing_response))
        assert outgoing_data.get("item", {}).get("needs_restock") is True, (
            f"Item should need restocking after the outgoing movement: "
            f"{outgoing_data}"
        )
        assert summary_count() == initial_count + 1, (
            "Below-minimum summary count should increase by one after stock "
            "falls below the minimum"
        )

        matching_items = filtered_items(item_name)
        assert len(matching_items) == 1, (
            f"Expected exactly one filtered item, got {matching_items}"
        )
        assert matching_items[0].get("id") == item_id, (
            f"Filtered item ID does not match the created item: {matching_items[0]}"
        )

        incoming_response = session.post(
            f"{base_url}/api/admin/inventory/items/{item_id}/movements",
            json={"type": "ENTRADA", "quantity": 1},
            headers=refresh_csrf_and_get_headers(),
            timeout=60,
        )
        assert incoming_response.status_code == 201, (
            f"Expected incoming movement response 201, got "
            f"{incoming_response.status_code}: {incoming_response.text}"
        )
        incoming_data = response_data(response_json(incoming_response))
        assert incoming_data.get("item", {}).get("needs_restock") is False, (
            f"Item should no longer need restocking after the incoming movement: "
            f"{incoming_data}"
        )
        assert summary_count() == initial_count, (
            "Below-minimum summary count should return to its initial value"
        )
        assert filtered_items(item_name) == [], (
            "The item should no longer appear in the below-minimum filtered list"
        )
    except requests.RequestException as exc:
        raise AssertionError(f"HTTP request failed: {exc}") from exc


if __name__ == "__main__":
    test_needs_restock_and_summary_follow_movements()