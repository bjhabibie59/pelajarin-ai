"""Storage service: Cloudflare R2 / S3-compatible object storage with a
local-filesystem fallback when no credentials are configured."""

import io
import os
import uuid
from typing import BinaryIO

from app.config import settings


class StorageService:
    def __init__(self):
        self.bucket = settings.storage_bucket
        self.endpoint = settings.storage_endpoint
        self.access_key = settings.storage_access_key
        self.secret_key = settings.storage_secret_key
        self._use_r2 = bool(self.endpoint and self.access_key and self.secret_key)

    def _get_r2_client(self):
        import boto3

        return boto3.client(
            "s3",
            endpoint_url=self.endpoint,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
        )

    async def upload(self, file_data: bytes, filename: str) -> str:
        ext = filename.rsplit(".", 1)[-1].lower()
        key = f"uploads/{uuid.uuid4()}.{ext}"
        if self._use_r2:
            client = self._get_r2_client()
            client.put_object(Bucket=self.bucket, Key=key, Body=file_data)
            return f"{self.endpoint}/{self.bucket}/{key}"
        else:
            # Fallback: local filesystem
            import os

            local_dir = os.path.join(
                os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"
            )
            os.makedirs(local_dir, exist_ok=True)
            local_path = os.path.join(local_dir, f"{uuid.uuid4()}.{ext}")
            with open(local_path, "wb") as f:
                f.write(file_data)
            # Store only the relative key: never leak absolute server paths to clients.
            return f"uploads/{os.path.basename(local_path)}"

    async def download(self, url: str) -> bytes:
        if self._use_r2 and url.startswith(self.endpoint or ""):
            client = self._get_r2_client()
            key = url.replace(f"{self.endpoint}/{self.bucket}/", "")
            obj = client.get_object(Bucket=self.bucket, Key=key)
            return obj["Body"].read()
        # Local key ("uploads/<name>") or absolute path, confined to the uploads dir.
        local_dir = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"
        )
        base = os.path.realpath(local_dir)
        relative = url.removeprefix("uploads/")
        candidate = url if os.path.isabs(url) else os.path.join(base, relative)
        path = os.path.realpath(candidate)
        if os.path.commonpath([base, path]) != base or not os.path.isfile(path):
            raise FileNotFoundError(f"File tidak ditemukan: {url}")
        with open(path, "rb") as f:
            return f.read()
