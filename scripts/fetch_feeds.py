#!/usr/bin/env python3
"""Fetch configured RSS/Atom feeds (plus non-X watchlist feeds) into inbox/<date>/feeds.json."""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import email.utils
import html
import html.parser
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import yaml

BRIEF_TZ = ZoneInfo("America/Chicago")
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
BLOCKED_DOMAINS = ("x.com", "twitter.com")


class _TextExtractor(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self._parts.append(data)

    def text(self) -> str:
        raw = html.unescape(" ".join(self._parts))
        return " ".join(raw.split())


def strip_html(raw: str | None, limit: int = 280) -> str:
    if not raw:
        return ""
    parser = _TextExtractor()
    parser.feed(raw)
    parser.close()
    text = parser.text()
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def local_name(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1].lower()
    return tag.lower()


def is_blocked_url(url: str) -> bool:
    try:
        host = (urllib.parse.urlparse(url).hostname or "").lower()
    except Exception:
        return True
    return any(host == d or host.endswith(f".{d}") for d in BLOCKED_DOMAINS)


def parse_timestamp(raw: str | None) -> dt.datetime | None:
    if not raw:
        return None
    val = raw.strip()
    if not val:
        return None
    try:
        parsed = email.utils.parsedate_to_datetime(val)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        pass
    try:
        iso = val.replace("Z", "+00:00")
        parsed = dt.datetime.fromisoformat(iso)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        return None


def find_child_text(elem: ET.Element, *names: str) -> str:
    wanted = {n.lower() for n in names}
    for child in elem:
        if local_name(child.tag) in wanted:
            txt = "".join(child.itertext()).strip()
            if txt:
                return txt
    return ""


def extract_atom_link(entry: ET.Element) -> str:
    fallback = ""
    for child in entry:
        if local_name(child.tag) != "link":
            continue
        href = (child.attrib.get("href") or "").strip()
        if not href:
            href = (child.text or "").strip()
        if not href:
            continue
        rel = (child.attrib.get("rel") or "alternate").lower()
        if rel == "alternate":
            return href
        if not fallback:
            fallback = href
    return fallback


def parse_feed_xml(xml_bytes: bytes, source_name: str) -> list[dict[str, Any]]:
    root = ET.fromstring(xml_bytes)
    root_name = local_name(root.tag)
    items: list[dict[str, Any]] = []

    if root_name == "feed":
        # Atom 1.0
        for child in root:
            if local_name(child.tag) != "entry":
                continue
            title = strip_html(find_child_text(child, "title"), limit=200)
            url = extract_atom_link(child)
            pub_raw = find_child_text(child, "published", "updated")
            pub_dt = parse_timestamp(pub_raw)
            summary = strip_html(find_child_text(child, "summary", "content"))
            if title and url:
                items.append(
                    {
                        "title": title,
                        "url": url,
                        "source": source_name,
                        "published_at": pub_dt.isoformat().replace("+00:00", "Z") if pub_dt else None,
                        "summary": summary,
                        "_ts": pub_dt.timestamp() if pub_dt else 0.0,
                    }
                )
    else:
        # RSS 2.0 / RSS 1.0 (RDF)
        candidates: list[ET.Element] = []
        for elem in root.iter():
            if local_name(elem.tag) == "item":
                candidates.append(elem)
        for item in candidates:
            title = strip_html(find_child_text(item, "title"), limit=200)
            url = find_child_text(item, "link", "guid")
            pub_raw = find_child_text(item, "pubdate", "date", "published", "updated")
            pub_dt = parse_timestamp(pub_raw)
            summary = strip_html(find_child_text(item, "description", "encoded", "summary"))
            if title and url and url.startswith(("http://", "https://")):
                items.append(
                    {
                        "title": title,
                        "url": url,
                        "source": source_name,
                        "published_at": pub_dt.isoformat().replace("+00:00", "Z") if pub_dt else None,
                        "summary": summary,
                        "_ts": pub_dt.timestamp() if pub_dt else 0.0,
                    }
                )

    return items


def fetch_one_feed(spec: dict[str, Any], window_hours: int, timeout: int = 12) -> dict[str, Any]:
    url = str(spec["url"]).strip()
    section = str(spec["section"]).strip()
    name = str(spec["name"]).strip()
    max_items = int(spec.get("max_items", 8))

    if is_blocked_url(url):
        return {
            "section": section,
            "name": name,
            "url": url,
            "ok": False,
            "error": "Blocked domain policy (x.com/twitter.com)",
            "items": [],
        }

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            raw = resp.read()
        parsed = parse_feed_xml(raw, name)
    except Exception as exc:
        return {
            "section": section,
            "name": name,
            "url": url,
            "ok": False,
            "error": str(exc),
            "items": [],
        }

    cutoff_ts = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=window_hours)).timestamp()
    fresh = [it for it in parsed if it["_ts"] >= cutoff_ts]
    if not fresh:
        # Keep up to 3 most recent dated entries (or undated entries) for lower-cadence blogs.
        fresh = sorted(parsed, key=lambda x: x["_ts"], reverse=True)[: min(3, max_items)]
    else:
        fresh = sorted(fresh, key=lambda x: x["_ts"], reverse=True)[:max_items]

    return {
        "section": section,
        "name": name,
        "url": url,
        "ok": True,
        "status": status,
        "count": len(fresh),
        "items": fresh,
    }


def collect_feed_specs(sources_path: Path, watchlist_path: Path | None) -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    if sources_path.exists():
        data = yaml.safe_load(sources_path.read_text(encoding="utf-8")) or {}
        for section_id, entries in (data.get("sources") or {}).items():
            for entry in entries or []:
                url = str(entry.get("url", "")).strip()
                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)
                specs.append(
                    {
                        "section": section_id,
                        "name": entry.get("name", url),
                        "url": url,
                        "max_items": entry.get("max_items", 10),
                    }
                )

    if watchlist_path and watchlist_path.exists():
        wdata = yaml.safe_load(watchlist_path.read_text(encoding="utf-8")) or {}
        for voice in wdata.get("voices") or []:
            voice_name = voice.get("name", "Watchlist")
            section_id = voice.get("section", "ai")
            for feed in voice.get("feeds") or []:
                url = str(feed.get("url", "")).strip()
                ftype = str(feed.get("type", "rss")).strip()
                if not url or url in seen_urls:
                    continue
                if is_blocked_url(url):
                    continue
                seen_urls.add(url)
                specs.append(
                    {
                        "section": section_id,
                        "name": f"{voice_name} ({ftype})",
                        "url": url,
                        "max_items": 4,
                    }
                )

    return specs


def default_brief_date() -> str:
    return dt.datetime.now(BRIEF_TZ).strftime("%Y-%m-%d")


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch configured RSS/Atom feeds into feeds.json")
    parser.add_argument("--date", default=default_brief_date(), help="Target date YYYY-MM-DD (default: today CT)")
    parser.add_argument("--sources", default="config/sources.yml", help="Path to sources.yml")
    parser.add_argument("--watchlist", default="config/watchlist.yml", help="Path to watchlist.yml")
    parser.add_argument("--out-dir", default="inbox", help="Base inbox output directory")
    parser.add_argument("--hours", type=int, default=72, help="Lookback window in hours (default: 72)")
    parser.add_argument("--timeout", type=int, default=12, help="HTTP timeout per feed in seconds")
    args = parser.parse_args()

    sources_path = Path(args.sources)
    watchlist_path = Path(args.watchlist) if args.watchlist else None
    specs = collect_feed_specs(sources_path, watchlist_path)

    if not specs:
        print("Error: no feeds configured.", file=sys.stderr)
        return 1

    results: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(fetch_one_feed, spec, args.hours, args.timeout) for spec in specs]
        for fut in concurrent.futures.as_completed(futures):
            results.append(fut.result())

    # Deterministic order matching config
    order_map = {spec["url"]: idx for idx, spec in enumerate(specs)}
    results.sort(key=lambda r: order_map.get(r["url"], 9999))

    sections_out: dict[str, list[dict[str, Any]]] = {}
    seen_item_urls: set[str] = set()
    feed_status: list[dict[str, Any]] = []
    ok_count = 0
    fail_count = 0

    for res in results:
        sec = res["section"]
        sections_out.setdefault(sec, [])
        if res["ok"]:
            ok_count += 1
            feed_status.append(
                {
                    "section": sec,
                    "name": res["name"],
                    "url": res["url"],
                    "ok": True,
                    "count": res["count"],
                }
            )
            for item in res["items"]:
                norm_url = item["url"].split("#", 1)[0]
                if norm_url in seen_item_urls:
                    continue
                seen_item_urls.add(norm_url)
                clean = {k: v for k, v in item.items() if k != "_ts"}
                sections_out[sec].append(clean)
        else:
            fail_count += 1
            feed_status.append(
                {
                    "section": sec,
                    "name": res["name"],
                    "url": res["url"],
                    "ok": False,
                    "error": res["error"],
                }
            )
            print(f"[warn] {res['name']} ({res['url']}): {res['error']}", file=sys.stderr)

    # Sort each section newest-first
    for sec in sections_out:
        sections_out[sec].sort(key=lambda it: it.get("published_at") or "", reverse=True)

    total_items = sum(len(v) for v in sections_out.values())
    payload = {
        "date": args.date,
        "fetched_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "window_hours": args.hours,
        "stats": {
            "feeds_total": len(specs),
            "feeds_ok": ok_count,
            "feeds_failed": fail_count,
            "items_total": total_items,
        },
        "feed_status": feed_status,
        "sections": sections_out,
    }

    out_path = Path(args.out_dir) / args.date / "feeds.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"Wrote {out_path} ({total_items} items from {ok_count}/{len(specs)} feeds; {fail_count} failed)."
    )
    if ok_count == 0:
        print("Error: all feeds failed.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
