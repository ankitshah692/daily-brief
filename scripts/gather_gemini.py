#!/usr/bin/env python3
"""Gather daily morning brief material per section via Gemini API + Google Search grounding."""

from __future__ import annotations

import argparse
import datetime as dt
import os
import sys
import time
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import yaml

BRIEF_TZ = ZoneInfo("America/Chicago")
DEFAULT_MODEL = "gemini-3.5-flash-lite"
FALLBACK_MODELS = ("gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash")


def redact_secret(text: str, secret: str) -> str:
    if not secret:
        return text
    return text.replace(secret, "[REDACTED]")


def default_brief_date() -> str:
    return dt.datetime.now(BRIEF_TZ).strftime("%Y-%m-%d")


def is_section_active(section: dict[str, Any], target_date: str, include_weekly: bool) -> bool:
    cadence = str(section.get("cadence", "daily")).strip().lower()
    if cadence != "weekly":
        return True
    if include_weekly:
        return True
    wanted_day = str(section.get("day_of_week", "sunday")).strip().lower()
    weekday_name = dt.date.fromisoformat(target_date).strftime("%A").lower()
    return weekday_name == wanted_day


def build_watchlist_hint(section_id: str, voices: list[dict[str, Any]]) -> str:
    matching = [v for v in voices if v.get("section") == section_id]
    if not matching:
        return ""
    names = ", ".join(str(v.get("name", "")).strip() for v in matching if v.get("name"))
    return f"- Watchlist voices to prioritize in public search results: {names}"


def render_prompt(
    template: str,
    section: dict[str, Any],
    target_date: str,
    voices: list[dict[str, Any]],
) -> str:
    sec_id = str(section.get("id", ""))
    tags = ", ".join(str(t) for t in (section.get("tags") or []))
    replacements = {
        "{date}": target_date,
        "{section_id}": sec_id,
        "{section_title}": str(section.get("title", sec_id)),
        "{cadence}": str(section.get("cadence", "daily")),
        "{max_items}": str(section.get("max_items", 5)),
        "{tags}": tags or "News",
        "{focus}": str(section.get("focus", "")).strip(),
        "{sources_hint}": str(section.get("sources_hint", "")).strip(),
        "{watchlist_hint}": build_watchlist_hint(sec_id, voices),
    }
    out = template
    for key, val in replacements.items():
        out = out.replace(key, val)
    return out.strip() + "\n"


def extract_grounded_sources(response: Any) -> list[tuple[str, str]]:
    sources: list[tuple[str, str]] = []
    seen: set[str] = set()
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        meta = getattr(cand, "grounding_metadata", None)
        if not meta:
            continue
        chunks = getattr(meta, "grounding_chunks", None) or []
        for chunk in chunks:
            web = getattr(chunk, "web", None)
            if not web:
                continue
            uri = str(getattr(web, "uri", "") or "").strip()
            title = str(getattr(web, "title", "") or uri).strip()
            if uri and uri not in seen:
                seen.add(uri)
                sources.append((title, uri))
    return sources


def build_model_candidates(primary_model: str) -> list[str]:
    ordered = [primary_model, *FALLBACK_MODELS]
    deduped: list[str] = []
    for m in ordered:
        if m and m not in deduped:
            deduped.append(m)
    return deduped


def should_retry_transient(msg: str) -> bool:
    lowered = msg.lower()
    return any(tok in lowered for tok in ("429", "503", "resource_exhausted", "unavailable", "timeout"))


def should_fallback_model(msg: str) -> bool:
    lowered = msg.lower()
    return any(
        tok in lowered
        for tok in (
            "not found",
            "404",
            "403",
            "permission",
            "deprecated",
            "not supported",
            "free tier",
            "grounding",
            "invalid argument",
            "400",
        )
    )


def call_gemini_with_search(
    client: Any,
    types_mod: Any,
    models: list[str],
    prompt: str,
    api_key: str,
) -> tuple[str, str, list[tuple[str, str]]]:
    config = types_mod.GenerateContentConfig(
        tools=[types_mod.Tool(google_search=types_mod.GoogleSearch())],
        temperature=1.0,
    )

    last_error = "Unknown Gemini API error"
    for model_name in models:
        for attempt in range(3):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                text = (getattr(response, "text", None) or "").strip()
                if not text:
                    raise RuntimeError(f"Empty response text from {model_name}")
                sources = extract_grounded_sources(response)
                return model_name, text, sources
            except Exception as exc:
                safe_msg = redact_secret(str(exc), api_key)
                last_error = f"{model_name}: {safe_msg}"
                if should_retry_transient(safe_msg) and attempt < 2:
                    time.sleep(2 ** (attempt + 1))
                    continue
                if should_fallback_model(safe_msg):
                    break
                raise RuntimeError(last_error) from None

    raise RuntimeError(last_error)


def main() -> int:
    parser = argparse.ArgumentParser(description="Gather grounded section notes via Gemini API")
    parser.add_argument("--date", default=default_brief_date(), help="Target date YYYY-MM-DD (default: today CT)")
    parser.add_argument("--sections-config", default="config/sections.yml", help="Path to sections.yml")
    parser.add_argument("--watchlist", default="config/watchlist.yml", help="Path to watchlist.yml")
    parser.add_argument("--prompt", default="prompts/gather_gemini.md", help="Path to gather_gemini.md template")
    parser.add_argument("--out-dir", default="inbox", help="Base inbox output directory")
    parser.add_argument(
        "--model",
        default=os.environ.get("GEMINI_MODEL", "").strip() or DEFAULT_MODEL,
        help=f"Primary Gemini model ID (default: {DEFAULT_MODEL})",
    )
    parser.add_argument("--include-weekly", action="store_true", help="Include weekly sections regardless of day")
    parser.add_argument("--dry-run", action="store_true", help="Render prompts and write placeholder without API calls")
    args = parser.parse_args()

    sections_data = yaml.safe_load(Path(args.sections_config).read_text(encoding="utf-8")) or {}
    all_sections = sections_data.get("sections") or []
    active_sections = [s for s in all_sections if is_section_active(s, args.date, args.include_weekly)]

    watchlist_path = Path(args.watchlist)
    voices: list[dict[str, Any]] = []
    if watchlist_path.exists():
        wdata = yaml.safe_load(watchlist_path.read_text(encoding="utf-8")) or {}
        voices = wdata.get("voices") or []

    template = Path(args.prompt).read_text(encoding="utf-8")
    models = build_model_candidates(args.model)

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    client = None
    types_mod = None
    if not args.dry_run:
        if not api_key:
            print("Error: GEMINI_API_KEY environment variable is not set.", file=sys.stderr)
            return 1
        from google import genai
        from google.genai import types as genai_types

        client = genai.Client(api_key=api_key)
        types_mod = genai_types

    now_utc = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    md_lines: list[str] = [
        f"# Gemini Gather — {args.date}",
        "",
        f"- Generated at: `{now_utc}`",
        f"- Active sections: `{', '.join(str(s.get('id')) for s in active_sections)}`",
        "",
    ]

    failures = 0
    for sec in active_sections:
        sec_id = str(sec.get("id", "unknown"))
        sec_title = str(sec.get("title", sec_id))
        prompt_text = render_prompt(template, sec, args.date, voices)

        md_lines.append(f"## {sec_title} (`{sec_id}`)")
        md_lines.append("")

        if args.dry_run:
            md_lines.append(f"_Dry run — would call `{models[0]}` with Google Search grounding._")
            md_lines.append("")
            md_lines.append("```text")
            md_lines.append(prompt_text.rstrip())
            md_lines.append("```")
            md_lines.append("")
            continue

        try:
            used_model, body, grounded = call_gemini_with_search(
                client, types_mod, models, prompt_text, api_key
            )
            md_lines.append(f"_Model: `{used_model}`_")
            md_lines.append("")
            md_lines.append(body)
            md_lines.append("")
            if grounded:
                md_lines.append("### Grounded Sources")
                for title, uri in grounded:
                    md_lines.append(f"- [{title}]({uri})")
                md_lines.append("")
            print(f"[ok] {sec_id}: gathered via {used_model} ({len(grounded)} grounded URLs)")
        except Exception as exc:
            failures += 1
            safe_err = redact_secret(str(exc), api_key)
            print(f"[error] {sec_id}: {safe_err}", file=sys.stderr)
            md_lines.append(f"_Gather failed for this section: {safe_err}_")
            md_lines.append("")

    out_path = Path(args.out_dir) / args.date / "gemini.md"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(md_lines).rstrip() + "\n", encoding="utf-8")
    print(f"Wrote {out_path} ({len(active_sections)} sections, {failures} failures).")

    if failures == len(active_sections) and active_sections and not args.dry_run:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
