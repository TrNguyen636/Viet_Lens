import json
import time

from app.graph.state import AgentState
from app.llm.groq_client import invoke_llm
from app.llm.prompts.response_prompts import RESPONSE_SYSTEM_PROMPT


# =========================================================
# RESPONSE NODE
# =========================================================

def response_node(state: AgentState):
    print("\n===================================")
    print(" RESPONSE NODE ")
    print("===================================\n")

    user_query = state.get("user_query", "")
    language = (state.get("language") or "vi").strip().lower()
    if language.startswith("ja"):
        target_lang_label = "JAPANESE"
    elif language.startswith("en"):
        target_lang_label = "ENGLISH"
    else:
        target_lang_label = "VIETNAMESE"

    if state.get("image") is None:
        context = {
            "mode": "text_only"
        }
    else:
        context = {
            "mode": "landmark_image",
            "landmark_name": state.get("landmark_name"),
            "city": state.get("detected_city"),
            "country": state.get("detected_country"),
            "is_valid_landmark": state.get("is_valid_landmark", True),
            "validation_error": state.get("validation_error", "")
        }

    print("\n===== RESPONSE CONTEXT =====\n")
    print(context)

    prompt = f"""
{RESPONSE_SYSTEM_PROMPT}

=========================================================
TARGET RESPONSE LANGUAGE: {target_lang_label}
=========================================================

=========================================================
USER QUERY
=========================================================

{user_query}

=========================================================
AVAILABLE INFORMATION
=========================================================

{json.dumps(context, indent=2, ensure_ascii=False)}

REMINDER: Obey TARGET RESPONSE LANGUAGE ({target_lang_label}) strictly!
"""

    t_llm0 = time.perf_counter()
    final_response = invoke_llm(prompt)
    response_llm_ms = round((time.perf_counter() - t_llm0) * 1000, 2)

    try:
        print("\n===== FINAL RESPONSE =====\n")
        print(final_response)
    except Exception:
        pass

    return {
        "final_answer": final_response,
        "timings": {
            "response_llm_ms": response_llm_ms
        }
    }
