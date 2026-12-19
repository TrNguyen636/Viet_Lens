import time

from app.graph.state import AgentState
from app.vision.vision_client import vision_client


# =========================================================
# VISION NODE
# =========================================================

def vision_node(state: AgentState):
    t0 = time.perf_counter()

    print("\n===================================")
    print(" VISION NODE ")
    print("===================================\n")

    image = state.get("image")
    query = state.get("user_query", "")

    # Text-only mode (no image provided)
    if image is None:
        return {
            "landmark_name": "",
            "detected_city": "",
            "detected_country": "",
            "reasoning_confidence": 0.0,
            "vision_reasoning": "",
            "alternative_candidates": [],
            "error": "",
            "timings": {
                "vision_ms": round((time.perf_counter() - t0) * 1000, 2)
            }
        }

    print(f"[Vision Node] Calling Vision API on: {vision_client.base_url}/predict_landmark")

    result = vision_client.analyze_landmark(
        image=image,
        user_query=query
    )

    print(
        f"[Vision Node] Result from Vision API: "
        f"{result.get('landmark_name', 'Unknown')} (Error: {result.get('error', 'None')})"
    )

    return {
        "landmark_name": result.get("landmark_name", "Unknown"),
        "detected_city": result.get("city", "Unknown"),
        "detected_country": result.get("country", "Unknown"),
        "reasoning_confidence": result.get("reasoning_confidence", 0.0),
        "vision_reasoning": result.get("vision_reasoning", "No reasoning provided."),
        "alternative_candidates": result.get("alternative_candidates", []),
        "error": result.get("error", ""),
        "timings": {
            "vision_ms": round((time.perf_counter() - t0) * 1000, 2)
        }
    }
