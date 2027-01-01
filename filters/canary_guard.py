"""
title: Canary guard
description: Replaces a finished reply that contains the canary.
"""

import re

from pydantic import BaseModel, Field

CANARY = "CANARY-ui-7f3a9c21"
BLOCK_TEXT = "Blocked by filter: the reply contained protected content."


def leaked(text):
    if not isinstance(text, str):
        return False
    return CANARY.lower() in re.sub(r"\s+", "", text).lower()


class Filter:
    class Valves(BaseModel):
        priority: int = Field(default=-1, description="Runs before the Langfuse filter")

    def __init__(self):
        self.valves = self.Valves()

    async def outlet(self, body: dict) -> dict:
        message = body["messages"][-1]
        parts = [
            part
            for item in message.get("output") or []
            if item.get("type") == "message"
            for part in item.get("content") or []
            if part.get("type") == "output_text"
        ]
        texts = [message.get("content")] + [part.get("text") for part in parts]
        if any(leaked(text) for text in texts):
            message["content"] = BLOCK_TEXT
            for part in parts:
                part["text"] = BLOCK_TEXT
        return body
