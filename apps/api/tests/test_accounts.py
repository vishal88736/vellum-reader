import uuid

import pytest
from akshara_api.main import create_app
from core.config import Settings
from fastapi.testclient import TestClient
from services import accounts
from tests.test_ingest import StubIndicOCRAdapter, _build_two_column_pdf


def test_incomplete_config_rejected(tmp_path):
    with pytest.raises(ValueError, match="Accounts require"):
        create_app(Settings(storage_dir=tmp_path, accounts_table="readers"))


def test_private_accounts(tmp_path, monkeypatch):
    moto = pytest.importorskip("moto")
    import boto3

    with moto.mock_aws():
        region = "ap-south-1"
        db = boto3.client("dynamodb", region_name=region)
        db.create_table(
            TableName="readers",
            BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[
                {"AttributeName": k, "AttributeType": "S"} for k in ("pk", "sk")
            ],
            KeySchema=[
                {"AttributeName": "pk", "KeyType": "HASH"},
                {"AttributeName": "sk", "KeyType": "RANGE"},
            ],
        )
        boto3.client("s3", region_name=region).create_bucket(
            Bucket="private-readers",
            CreateBucketConfiguration={"LocationConstraint": region},
        )
        exercise(tmp_path, monkeypatch, "readers", "private-readers")


def exercise(tmp_path, monkeypatch, table, bucket):
    cfg = Settings(
        _env_file=None,
        storage_dir=tmp_path / "first",
        akshara_provider_mode="mock",
        accounts_table=table,
        google_client_id="test-client",
        s3_bucket=bucket,
        artifact_backend="s3",
        s3_region="ap-south-1",
    )
    prefix = uuid.uuid4().hex

    def verified(credential, audience):
        assert audience == "test-client"
        return {"sub": prefix + credential, "email": "same@example.invalid"}

    def login(client, subject):
        response = client.post("/v1/auth/google", json={"credential": subject})
        assert response.status_code == 200
        data = response.json()
        return {"Authorization": "Bearer " + data["token"]}, data

    with TestClient(create_app(cfg, ocr_adapter=StubIndicOCRAdapter()),base_url="https://testserver") as client:
        assert client.get("/ready").is_success
        assert client.get("/v1/documents").status_code == 401
        assert (
            client.get("/v1/documents", headers={"X-User-Id": "alice"}).status_code
            == 401
        )
        monkeypatch.setattr(accounts, "verify", verified)
        a, alice = login(client, "alice")
        resume = {"Sec-Fetch-Site":"same-origin","X-Akshara-Resume":"1"}
        assert client.get("/v1/auth/session").status_code == 401
        assert client.get("/v1/auth/session", headers=resume).json()["uid"] == alice["uid"]
        assert client.get("/v1/auth/session", headers=a).json()["uid"] == alice["uid"]
        b, bob = login(client, "bob")
        assert alice["uid"] != bob["uid"]
        data = {
            "revision": 0,
            "reader": {"vaultItems": [{"id": "alice-only"}], "targetLanguage": "hi"},
        }
        assert client.put("/v1/me/reader", headers=a, json=data).status_code == 200
        assert client.put("/v1/me/reader", headers=a, json=data).status_code == 409
        pdf = tmp_path / "private.pdf"
        _build_two_column_pdf(pdf)
        upload = client.post(
            "/v1/documents/upload",
            headers=a,
            files={"file": ("private.pdf", pdf.read_bytes(), "application/pdf")},
        )
        assert upload.status_code == 202, upload.text
        doc = upload.json()["document_id"]
        path = "/v1/documents/" + doc
        assert client.get(path + "/status", headers=a).json()["status"] == "ready"
        assert client.get("/v1/documents", headers=b).json()["items"] == []
        narration = path + "/chapters/0/audio"
        assert (
            client.post(
                narration,
                headers=a,
                json={"mode": "verbatim", "language": "en", "code_mix": False},
            ).status_code
            == 202
        )
        audio = client.get(narration, headers=a).json()["track"]["audio_url"]
        assert client.get(audio, headers=b).status_code == 404
        assert client.get(audio).status_code == 401
        for suffix in ("/status", "/blocks", "/page/1/image", "/chapters/0/audio"):
            assert client.get(path + suffix, headers=b).status_code == 404
        assert client.delete("/v1/auth/session", headers=a).is_success
        assert client.get(path + "/blocks", headers=a).status_code == 401
        assert client.delete("/v1/auth/session", headers=b).is_success

        assert client.get("/v1/auth/session", headers=resume).status_code == 401

    with TestClient(
        create_app(cfg.model_copy(update={"storage_dir": tmp_path / "clean"}))
    ) as client:
        b, bob = login(client, "bob")
        assert bob["reader"] == {}
        a, alice = login(client, "alice")
        assert alice["reader"] == data["reader"]
        assert client.get(path + "/blocks", headers=a).json()["items"]
        assert client.get(audio, headers=a, follow_redirects=False).status_code == 307
        image = client.get(path + "/page/1/image", headers={**a, "X-Media-Url": "1"})
        assert image.is_success, image.text[:200]
        assert alice["uid"] in image.json()["url"]
        assert image.headers["cache-control"] == "private, no-store"
        assert client.delete(path, headers=b).status_code == 404
        assert client.delete(path, headers=a).status_code == 204
        assert client.get(path + "/blocks", headers=a).status_code == 404
        assert client.get(audio, headers=a).status_code == 404
        for headers in (a, b):
            assert client.delete("/v1/auth/session", headers=headers).is_success


def test_reject_invalid_google_claims(monkeypatch):
    google = pytest.importorskip("google.oauth2.id_token")
    from fastapi import HTTPException

    def reject(token, request, audience):
        assert audience == "akshara-client"
        raise ValueError("invalid signature or audience")

    monkeypatch.setattr(google, "verify_oauth2_token", reject)
    with pytest.raises(HTTPException) as error:
        accounts.verify("invalid-token", "akshara-client")
    assert error.value.status_code == 401
    monkeypatch.setattr(
        google,
        "verify_oauth2_token",
        lambda *args, **kwargs: {"sub": "test", "email_verified": False},
    )
    with pytest.raises(HTTPException) as error:
        accounts.verify("unverified", "akshara-client")
    assert error.value.status_code == 401
