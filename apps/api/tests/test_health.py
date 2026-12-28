from fastapi.testclient import TestClient

from akshara_api.main import app

client = TestClient(app)


def test_health_endpoint_returns_ok_payload() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "akshara-api"
    assert body["version"] == "0.1.0"
    assert body["environment"] == "development"
    assert "timestamp" in body


def test_cors_allows_local_web_and_lan_mobile_origins() -> None:
    for origin in (
        "http://localhost:8081",
        "http://localhost:19006",
        "http://192.168.1.42:8081",
    ):
        response = client.options(
            "/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == origin
        assert response.headers.get("access-control-allow-credentials") == "true"


def test_cors_blocks_untrusted_origin() -> None:
    response = client.options(
        "/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in response.headers


def test_cors_allows_expo_app_and_comma_separated_origins() -> None:
    from akshara_api.config import Settings

    expo_resp = client.options(
        "/health",
        headers={
            "Origin": "https://akshara--preview.expo.app",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert expo_resp.status_code == 200
    assert expo_resp.headers.get("access-control-allow-origin") == "https://akshara--preview.expo.app"

    cfg = Settings(_env_file=None, CORS_ORIGINS="https://akshara.expo.app, http://localhost:8081")
    assert cfg.cors_origins == ["https://akshara.expo.app", "http://localhost:8081"]


def test_serves_static_expo_web_routes_and_keeps_api_404(tmp_path) -> None:
    from akshara_api.config import Settings
    from akshara_api.main import create_app

    web = tmp_path / "web"
    (web / "doc").mkdir(parents=True)
    (web / "_expo" / "static").mkdir(parents=True)
    (web / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (web / "reader.html").write_text("<html>reader</html>", encoding="utf-8")
    (web / "doc" / "[id].html").write_text("<html>doc-route</html>", encoding="utf-8")
    (web / "_expo" / "static" / "app.js").write_text("console.log('ok')", encoding="utf-8")

    web_app = create_app(Settings(_env_file=None, storage_dir=tmp_path / "data", AKSHARA_WEB_DIST_DIR=web))
    c = TestClient(web_app)
    assert c.get("/").text == "<html>home</html>"
    assert c.get("/reader").text == "<html>reader</html>"
    assert c.get("/doc/sample_attention").text == "<html>doc-route</html>"
    asset = c.get("/_expo/static/app.js")
    assert asset.status_code == 200 and "immutable" in asset.headers.get("cache-control", "")
    assert c.get("/v1/does-not-exist").status_code == 404
    assert c.get("/%2e%2e/secret").status_code in {200, 404}
    assert "secret" not in c.get("/%2e%2e/secret").text
    assert c.get("/health").status_code == 200
