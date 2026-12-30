"""Sync official Israeli Food Transparency (PriceFull) catalogs for Zolinsky.

Writes compact gzipped JSON snapshots under data/catalogs/<store_key>.json.gz
and data/catalog-meta.json. Optionally upserts public prices to Supabase when
SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in the environment.

IMPORTANT: Syncs PUBLIC price catalog data ONLY. Never touches user data.
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(WORKSPACE_ROOT))

import transparency_scanner as scanner  # noqa: E402

DATA_DIR = WORKSPACE_ROOT / "data"
CATALOGS_DIR = DATA_DIR / "catalogs"
META_PATH = DATA_DIR / "catalog-meta.json"
DEFAULT_STORES = ["shufersal", "victory", "rami_levy", "carrefour", "hatzi_hinam"]
UPSERT_BATCH_SIZE = 500


def compact_items(items: list[dict[str, Any]]) -> list[list[Any]]:
    """Deduplicate by item code (or name) and pack rows as compact tuples."""
    seen: set[str] = set()
    rows: list[list[Any]] = []
    for item in items:
        code = str(item.get("code") or "").strip()
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        try:
            price = round(float(item.get("price", 0)), 2)
        except (TypeError, ValueError):
            continue
        if price < 0:
            continue
        dedupe_key = code or f"name:{name}"
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        rows.append(
            [
                code,
                name,
                str(item.get("manufacturer") or "").strip(),
                str(item.get("unit_qty") or "").strip(),
                str(item.get("unit_measure") or "").strip(),
                price,
            ]
        )
    return rows


def write_gzip_snapshot(store_key: str, rows: list[list[Any]]) -> Path:
    """Write a compact gzipped JSON array snapshot for a store."""
    CATALOGS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = CATALOGS_DIR / f"{store_key}.json.gz"
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(out_path, "wb", compresslevel=6) as fh:
        fh.write(payload)
    return out_path


def load_existing_snapshot(store_key: str) -> list[list[Any]]:
    """Load an existing local gzipped snapshot if available."""
    path = CATALOGS_DIR / f"{store_key}.json.gz"
    if not path.is_file():
        return []
    with gzip.open(path, "rb") as fh:
        return json.loads(fh.read().decode("utf-8"))


def upsert_supabase(
    supabase_url: str,
    service_key: str,
    store_key: str,
    store_label: str,
    rows: list[list[Any]],
    synced_at: str,
) -> tuple[bool, str]:
    """Upsert public catalog rows to Supabase REST API (no external deps needed)."""
    base = supabase_url.rstrip("/")
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }

    try:
        for i in range(0, len(rows), UPSERT_BATCH_SIZE):
            batch = rows[i : i + UPSERT_BATCH_SIZE]
            records = [
                {
                    "store_key": store_key,
                    "item_code": row[0] or f"name:{row[1]}",
                    "item_name": row[1],
                    "manufacturer": row[2],
                    "unit_qty": row[3],
                    "unit_measure": row[4],
                    "price": row[5],
                    "updated_at": synced_at,
                }
                for row in batch
            ]
            req = urllib.request.Request(
                f"{base}/rest/v1/store_prices?on_conflict=store_key,item_code",
                data=json.dumps(records, ensure_ascii=False).encode("utf-8"),
                headers=headers,
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45):
                pass

        meta_record = [
            {
                "store_key": store_key,
                "store_label": store_label,
                "item_count": len(rows),
                "synced_at": synced_at,
                "source_status": "ok",
            }
        ]
        meta_req = urllib.request.Request(
            f"{base}/rest/v1/catalog_sync_meta?on_conflict=store_key",
            data=json.dumps(meta_record, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        with urllib.request.urlopen(meta_req, timeout=30):
            pass
        return True, "synced"
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as exc:
        return False, str(exc)


def fetch_store(store_key: str, seed_dir: Path | None, prefer_seed: bool) -> tuple[list[list[Any]], str, str | None]:
    """Fetch catalog live from transparency portal, falling back to seed or existing snapshot."""
    if prefer_seed and seed_dir is not None:
        seed_file = seed_dir / f"{store_key}.json"
        if seed_file.is_file():
            raw = json.loads(seed_file.read_text(encoding="utf-8"))
            return compact_items(raw), "seed_cache", None

    _, fetcher = scanner.STORE_FETCHERS[store_key]
    try:
        raw = fetcher()
        if not raw:
            raise RuntimeError("Empty catalog returned")
        return compact_items(raw), "live_transparency", None
    except Exception as exc:  # noqa: BLE001
        err_msg = str(exc)
        if seed_dir is not None:
            seed_file = seed_dir / f"{store_key}.json"
            if seed_file.is_file():
                raw = json.loads(seed_file.read_text(encoding="utf-8"))
                return compact_items(raw), "seed_fallback", err_msg
        existing = load_existing_snapshot(store_key)
        if existing:
            return existing, "existing_snapshot_fallback", err_msg
        return [], "error", err_msg


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync public supermarket price catalogs for Zolinsky.")
    parser.add_argument("--stores", nargs="+", default=DEFAULT_STORES, help="Store keys to sync.")
    parser.add_argument("--seed-from", type=Path, default=None, help="Optional cache directory for fallback/seeding.")
    parser.add_argument("--prefer-seed", action="store_true", help="Use seed directory directly without network fetch.")
    parser.add_argument("--skip-supabase", action="store_true", help="Skip Supabase upload even if env vars exist.")
    args = parser.parse_args()

    synced_at = datetime.now(timezone.utc).isoformat()
    supabase_url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or ""
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    use_supabase = (not args.skip_supabase) and bool(supabase_url and service_key)

    meta_stores: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=len(args.stores)) as pool:
        futures = {
            pool.submit(fetch_store, s, args.seed_from, args.prefer_seed): s
            for s in args.stores
        }
        for fut in as_completed(futures):
            store_key = futures[fut]
            store_label = scanner.STORE_FETCHERS[store_key][0]
            rows, source_status, err_msg = fut.result()
            gz_path = write_gzip_snapshot(store_key, rows) if rows else None

            supabase_status = "skipped"
            if use_supabase and rows:
                ok, msg = upsert_supabase(supabase_url, service_key, store_key, store_label, rows, synced_at)
                supabase_status = msg if ok else f"error: {msg}"

            meta_stores[store_key] = {
                "label": store_label,
                "item_count": len(rows),
                "source_status": source_status,
                "size_kb": round(gz_path.stat().st_size / 1024, 1) if gz_path else 0,
                "synced_at": synced_at,
                "supabase_status": supabase_status,
                **({"error": err_msg} if err_msg else {}),
            }
            print(f"[{store_key}] {len(rows)} items ({source_status}) supabase={supabase_status}")

    ordered_meta = {s: meta_stores[s] for s in args.stores if s in meta_stores}
    meta = {
        "schema_version": 1,
        "synced_at": synced_at,
        "total_items": sum(m["item_count"] for m in ordered_meta.values()),
        "stores": ordered_meta,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {META_PATH} (total {meta['total_items']} items)")


if __name__ == "__main__":
    main()
