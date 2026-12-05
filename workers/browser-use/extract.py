# /// script
# requires-python = ">=3.11"
# dependencies = ["browser-use==1.0.9"]
# ///
"""Reads the products on one store page with browser-use and prints them as JSON.

Called by the STILINDEX crawl worker:

    uv run --script extract.py --url <https url> --schema <json> --prompt <text>

It always drives a local, headless browser and a language model chosen from
the caller's own API key. It never uses the vendor's hosted browser or hosted
model, whatever is in the environment. The last line it prints is one JSON
object: {"ok": true, "data": [...]} or {"ok": false, "error": "..."}.

Not verified against a live model: no key was available when this was written.
The calls follow the browser-use documentation as read on 2026-12-05.
"""

import argparse
import asyncio
import json
import os
import sys
from urllib.parse import urlparse

# Set before the library is imported: no usage statistics, no sign-in prompt.
os.environ["ANONYMIZED_TELEMETRY"] = "false"
os.environ["BROWSER_USE_AUTO_LOGIN"] = "false"

# The agent reads one page; a handful of steps is enough and bounds the cost.
MAX_STEPS = 8
TIMEOUT_SECONDS = 120

# Overridable with STILINDEX_LLM_MODEL. Defaults are the ids the documentation shows.
DEFAULT_MODELS = {
    "OPENAI_API_KEY": "gpt-6-luna",
    "ANTHROPIC_API_KEY": "claude-sonnet-5-5",
    "GOOGLE_API_KEY": "gemini-3.5-flash",
}


def finish(payload: dict, code: int) -> None:
    print(json.dumps(payload))
    sys.exit(code)


def fail(message: str) -> None:
    finish({"ok": False, "error": message}, 1)


def choose_model():
    """The model for whichever key the user has set, in a fixed order."""
    from browser_use import ChatAnthropic, ChatGoogle, ChatOpenAI

    classes = {"OPENAI_API_KEY": ChatOpenAI, "ANTHROPIC_API_KEY": ChatAnthropic, "GOOGLE_API_KEY": ChatGoogle}
    for key, model_class in classes.items():
        if os.environ.get(key):
            return model_class(os.environ.get("STILINDEX_LLM_MODEL") or DEFAULT_MODELS[key])
    return None


async def extract(url: str, prompt: str) -> dict:
    from browser_use import Agent, Browser
    from pydantic import BaseModel

    class Product(BaseModel):
        sku: str | None = None
        url: str
        title: str
        brand: str | None = None
        priceSEK: float | None = None
        originalPriceSEK: float | None = None
        imageUrl: str | None = None
        colour: str | None = None

    class Products(BaseModel):
        refused: bool = False
        reason: str | None = None
        products: list[Product] = []

    model = choose_model()
    if model is None:
        fail("Set OPENAI_API_KEY, ANTHROPIC_API_KEY or GOOGLE_API_KEY.")

    host = urlparse(url).hostname or ""
    # A browser is always passed explicitly: the library's default is its hosted one.
    browser = Browser("chromium", headless=True, allowed_domains=[host])
    task = (
        f"Open {url} and read it. {prompt} "
        "Stay on this page: do not follow links, do not log in, do not submit forms, "
        "and do not try to get past any challenge or CAPTCHA. If the page is an error, a challenge or refuses access, "
        "set refused to true and say in reason what it showed."
    )
    agent = Agent(task=task, llm=model, browser=browser, output_model_schema=Products)
    history = await agent.run(max_steps=MAX_STEPS, timeout=TIMEOUT_SECONDS)

    found = history.structured_output
    if found is None:
        fail("The run did not finish with a result.")
    return found.model_dump()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", required=True)
    # The schema is fixed in this script; the argument is accepted so every structured backend is called the same way.
    parser.add_argument("--schema", default="{}")
    parser.add_argument("--prompt", required=True)
    args = parser.parse_args()

    if urlparse(args.url).scheme != "https":
        fail("Only https pages are read.")

    try:
        data = asyncio.run(extract(args.url, args.prompt))
    except SystemExit:
        raise
    except Exception as error:  # noqa: BLE001 - every failure becomes one JSON line for the worker
        fail(f"{type(error).__name__}: {str(error)[:300]}")
    finish({"ok": True, "data": data}, 0)


if __name__ == "__main__":
    main()
