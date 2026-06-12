from __future__ import annotations

import json
import os

from google import genai

from config import get_gemini_api_key
from services.analytics import build_report_context

REPORT_PROMPT = """당신은 ERP 데이터 기반 경영분석 전문가입니다.
아래 JSON 데이터를 분석하여 한국어 경영분석보고서를 Markdown 형식으로 작성하세요.

보고서 구조 (반드시 포함):
## 1. 경영 요약 (Executive Summary)
## 2. 매출·수익 분석
## 3. 채널·고객 세그먼트 인사이트
## 4. 상품·재고 관점 분석
## 5. 리스크 및 개선 제안
## 6. 향후 전략 제안

작성 지침:
- 구체적인 수치와 비율을 인용하세요
- 데이터에 기반한 실행 가능한 제안을 포함하세요
- 전문적이지만 이해하기 쉬운 한국어로 작성하세요
- 표나 bullet list를 적절히 활용하세요

분석 데이터:
{data}
"""

GEMINI_MODELS = (
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-flash",
)


def generate_report(tables: dict) -> str:
    api_key = get_gemini_api_key()
    if not api_key:
        raise ValueError(
            ".env 파일에 GEMINI_API_KEY가 없습니다. "
            "프로젝트 루트의 .env를 저장한 뒤 서버를 재시작하거나 보고서 생성을 다시 시도해 주세요."
        )

    context = build_report_context(tables)
    data_json = json.dumps(context, ensure_ascii=False, indent=2)
    prompt = REPORT_PROMPT.format(data=data_json)

    client = genai.Client(api_key=api_key)

    last_error: Exception | None = None
    for model_name in GEMINI_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            text = response.text
            if text:
                return text.strip()
        except Exception as exc:
            last_error = exc
            continue

    raise RuntimeError(
        "Gemini 보고서 생성에 실패했습니다. API 키와 모델 접근 권한을 확인해 주세요. "
        f"상세: {last_error}"
    )
