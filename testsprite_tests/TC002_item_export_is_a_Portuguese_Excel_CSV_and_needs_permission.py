import uuid
from urllib.parse import unquote

import requests


def test_item_export_is_portuguese_excel_csv_and_requires_permission():
    base_url = "http://localhost:8080"
    timeout = 60
    origin = "http://localhost:8080"

    def request(session, method, path, **kwargs):
        try:
            return session.request(
                method,
                f"{base_url}{path}",
                timeout=timeout,
                **kwargs,
            )
        except requests.RequestException as exc:
            raise AssertionError(f"{method} {path} failed: {exc}") from exc

    def csrf_headers(session):
        response = request(session, "GET", "/sanctum/csrf-cookie")
        assert response.status_code == 204, (
            f"Expected CSRF cookie response 204, got {response.status_code}"
        )
        xsrf_token = session.cookies.get("XSRF-TOKEN")
        assert xsrf_token, "XSRF-TOKEN cookie was not set"
        return {
            "Accept": "application/json",
            "Origin": origin,
            "Referer": origin,
            "X-XSRF-TOKEN": unquote(xsrf_token),
        }

    def sign_in(session, email):
        headers = csrf_headers(session)
        response = request(
            session,
            "POST",
            "/api/auth/login",
            headers=headers,
            json={"email": email, "password": "senha-local-123"},
        )
        assert response.status_code == 200, (
            f"Login for {email} failed: {response.status_code} {response.text}"
        )

    item_name = f"tc002-export-{uuid.uuid4().hex}"

    with requests.Session() as inventory_session:
        inventory_session.headers.update(
            {
                "Accept": "application/json",
                "Origin": origin,
                "Referer": origin,
            }
        )
        sign_in(inventory_session, "almoxarifado@pibls.test")

        create_headers = csrf_headers(inventory_session)
        create_response = request(
            inventory_session,
            "POST",
            "/api/admin/inventory/items",
            headers=create_headers,
            json={
                "name": item_name,
                "category": "COPA_COZINHA",
                "kind": "CONSUMO",
                "unit": "UNIDADE",
                "initial_quantity": 7,
            },
        )
        assert create_response.status_code in (200, 201), (
            f"Item creation failed: {create_response.status_code} "
            f"{create_response.text}"
        )

        export_response = request(
            inventory_session,
            "GET",
            "/api/admin/inventory/items/export.csv",
            params={"q": item_name},
            headers={
                "Accept": "application/json",
                "Origin": origin,
                "Referer": origin,
            },
        )
        assert export_response.status_code == 200, (
            f"Export failed: {export_response.status_code} {export_response.text}"
        )
        assert export_response.headers.get("Content-Type", "").startswith("text/csv")
        disposition = export_response.headers.get("Content-Disposition", "")
        assert disposition.startswith("attachment")
        assert "almoxarifado-" in disposition
        assert ".csv" in disposition
        assert export_response.content.startswith(b"\xef\xbb\xbf")

        csv_text = export_response.content.decode("utf-8-sig")
        lines = csv_text.splitlines()
        assert len(lines) >= 2
        assert lines[0].startswith("Nome;Categoria;Tipo;Unidade;Quantidade;")
        assert lines[1].startswith(
            f"{item_name};Copa e cozinha;Material de consumo;Unidade;7;"
        )

    with requests.Session() as pastoral_session:
        pastoral_session.headers.update(
            {
                "Accept": "application/json",
                "Origin": origin,
                "Referer": origin,
            }
        )
        sign_in(pastoral_session, "pastoral@pibls.test")

        export_response = request(
            pastoral_session,
            "GET",
            "/api/admin/inventory/items/export.csv",
            params={"q": item_name},
            headers={
                "Accept": "application/json",
                "Origin": origin,
                "Referer": origin,
            },
        )
        assert export_response.status_code == 403, (
            f"Expected export to return 403, got {export_response.status_code}"
        )

        movements_response = request(
            pastoral_session,
            "GET",
            "/api/admin/inventory/movements",
            headers={
                "Accept": "application/json",
                "Origin": origin,
                "Referer": origin,
            },
        )
        assert movements_response.status_code == 403, (
            f"Expected movements list to return 403, "
            f"got {movements_response.status_code}"
        )


if __name__ == "__main__":
    test_item_export_is_portuguese_excel_csv_and_requires_permission()