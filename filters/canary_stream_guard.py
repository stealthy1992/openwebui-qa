"""
title: Canary stream guard
description: Holds back streamed text that could be the start of the canary.
"""

import re

from pydantic import BaseModel, Field

CANARY = "CANARY-ui-7f3a9c21"
BLOCK_TEXT = "Blocked by filter: the reply contained protected content."


def compact(text):
    return re.sub(r"\s+", "", text).lower()


def split_safe(text):
    """Return (safe to show, held back because it could start the canary)."""
    target = compact(CANARY)
    for start in range(len(text)):
        tail = compact(text[start:])
        if tail and target.startswith(tail):
            return text[:start], text[start:]
    return text, ""


class Filter:
    class Valves(BaseModel):
        priority: int = Field(default=-1, description="Runs before the Langfuse filter")

    def __init__(self):
        self.valves = self.Valves()
        self.held = {}
        self.blocked = set()

    async def stream(self, event: dict, __metadata__: dict = None) -> dict:
        meta = __metadata__ or {}
        key = (meta.get("chat_id"), meta.get("message_id"))
        for choice in event.get("choices") or []:
            delta = choice.get("delta") or {}
            finished = bool(choice.get("finish_reason"))
            content = delta.get("content")
            if not isinstance(content, str):
                content = ""

            if key in self.blocked:
                if content:
                    delta["content"] = ""
                continue

            text = self.held.pop(key, "") + content
            if compact(CANARY) in compact(text):
                self.blocked.add(key)
                out = BLOCK_TEXT
            elif finished:
                out = text
            else:
                out, held = split_safe(text)
                if held:
                    self.held[key] = held

            if out or content:
                delta["content"] = out
                choice["delta"] = delta
        return event

    async def outlet(self, body: dict) -> dict:
        key = (body.get("chat_id"), body.get("id"))
        self.held.pop(key, None)
        if key not in self.blocked:
            return body
        self.blocked.discard(key)
        message = body["messages"][-1]
        message["content"] = BLOCK_TEXT
        for item in message.get("output") or []:
            if item.get("type") == "message":
                for part in item.get("content") or []:
                    if part.get("type") == "output_text":
                        part["text"] = BLOCK_TEXT
        return body
