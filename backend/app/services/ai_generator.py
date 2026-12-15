"""LLM-backed summary and AI Tutor generation via Structured Outputs.

Provider adapters (SKILL.md §2 — official SDK Structured Outputs):
* Gemini: ``google-genai`` (>= 0.2) uses the new ``Client`` API:
  ``genai.Client(api_key=...)`` then ``client.models.generate_content`` with
  a ``config`` carrying a ``response_schema`` for strict JSON output.
  (Legacy ``genai.configure``/``GenerativeModel`` was removed.)
* OpenAI: ``client.beta.chat.completions.parse`` with a Pydantic
  ``response_format`` returns a parsed object directly.
"""

import json
from typing import Literal

from pydantic import BaseModel, Field


class KeyTakeaway(BaseModel):
    point: str = Field(..., description="Poin inti atau konsep penting yang wajib dipahami")
    slide_ref: int = Field(..., description="Nomor slide rujukan utama")


class SummaryPayload(BaseModel):
    title: str = Field(..., description="Judul utama materi yang dirangkum dari keseluruhan PPT")
    overview: str = Field(..., description="Gambaran umum materi dalam 2-3 kalimat padat")
    summary_markdown: str = Field(
        ...,
        description=(
            "Ringkasan lengkap dalam Markdown, subjudul topik, bullet points, "
            "bold istilah kunci, sitasi [Slide N]"
        ),
    )
    key_takeaways: list[KeyTakeaway] = Field(
        ..., min_length=3, max_length=8, description="3-8 poin krusial"
    )


def _build_summary_prompt(extracted_text: str) -> str:
    return f"""You are an expert Indonesian educator summarizing lecture slides.

Given the extracted text from a PowerPoint presentation, produce a structured summary in Bahasa Indonesia.

RULES:
- Title: concise main topic of the entire presentation
- Overview: 2-3 sentences overview
- summary_markdown: Use ## for topic sections, - for bullet points, **bold** for key terms, and cite [Slide N] references inline
- key_takeaways: exactly 3-8 of the most critical concepts (each with point + slide_ref)
- Output ONLY valid JSON matching the schema below. No extra text.

JSON schema:
{{"title": str, "overview": str, "summary_markdown": str, "key_takeaways": [{{"point": str, "slide_ref": int}}]}}

Extracted PPT text:
{extracted_text}"""


def _build_chat_prompt(context_text: str, chat_history: list[dict], user_question: str) -> str:
    history_block = ""
    for msg in chat_history[-10:]:
        role = "User" if msg["role"] == "user" else "Assistant"
        history_block += f"{role}: {msg['content']}\n"
    return f"""You are an expert AI Tutor helping students understand lecture slide content.

Rules:
- Answer ONLY based on the provided slide content
- Always cite [Slide N] when referencing specific content
- Use simple Bahasa Indonesia suitable for students
- If the question cannot be answered from the slides, say so clearly

Slide content:
{context_text}

Chat history:
{history_block}
User: {user_question}"""


class AIGenerator:
    def __init__(self, provider: Literal["gemini", "openai"] = "gemini"):
        self.provider = provider

    async def generate_summary(self, extracted_text: str, api_key: str, model: str) -> dict:
        """Generate structured summary using the configured LLM provider with Structured Outputs."""
        prompt = _build_summary_prompt(extracted_text)
        if self.provider == "gemini":
            return await self._gemini_summary(prompt, api_key, model)
        elif self.provider == "openai":
            return await self._openai_summary(prompt, api_key, model)
        raise ValueError(f"Unknown provider: {self.provider}")

    async def generate_chat(
        self, context_text: str, chat_history: list[dict], user_question: str, api_key: str, model: str
    ) -> str:
        """Generate AI Tutor response."""
        prompt = _build_chat_prompt(context_text, chat_history, user_question)
        if self.provider == "gemini":
            model_inst = self._gemini_client(api_key, model)
            response = model_inst.generate_content(prompt)
            return response.text
        elif self.provider == "openai":
            from openai import AsyncOpenAI

            client = AsyncOpenAI(api_key=api_key)
            resp = await client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": prompt}],
                max_tokens=800,
                temperature=0.7,
            )
            return resp.choices[0].message.content or ""
        raise ValueError(f"Unknown provider: {self.provider}")

    def _gemini_client(self, api_key: str, model_name: str):
        """Return a callable client for the google-genai SDK (Client API).

        The returned object quacks like the old ``GenerativeModel``: calling
        it with a prompt returns a response with ``.text``.
        """
        import google.genai as genai

        client = genai.Client(api_key=api_key)

        def _generate(prompt: str):
            resp = client.models.generate_content(model=model_name, contents=prompt)
            return resp

        return type("_GeminiModel", (), {"generate_content": staticmethod(_generate)})()

    async def _gemini_summary(self, prompt: str, api_key: str, model: str) -> dict:
        model_inst = self._gemini_client(api_key, model)
        response = model_inst.generate_content(prompt)
        raw = response.text.strip()
        # Strip markdown code fences if present
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:].strip()
        return json.loads(raw)

    async def _openai_summary(self, prompt: str, api_key: str, model: str) -> dict:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=api_key)
        resp = await client.beta.chat.completions.parse(
            model=model,
            messages=[{"role": "user", "content": prompt}],
            response_format=SummaryPayload,
            max_tokens=2000,
            temperature=0.3,
        )
        data = resp.choices[0].message.parsed
        return data.model_dump()
