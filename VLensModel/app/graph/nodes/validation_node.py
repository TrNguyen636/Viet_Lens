import time

from app.graph.state import AgentState


# =========================================================
# VALIDATION NODE
# =========================================================

def validation_node(state: AgentState):
    t0 = time.perf_counter()

    # Text-only requests do not undergo image landmark validation
    if state.get("image") is None:
        return {
            "is_valid_landmark": True,
            "validation_error": "",
            "timings": {
                "validation_ms": round((time.perf_counter() - t0) * 1000, 2)
            }
        }

    landmark_name = state.get("landmark_name", "Unknown")
    confidence = state.get("reasoning_confidence", 0.0)
    candidates = state.get("alternative_candidates", [])
    error = state.get("error", "")

    is_valid_landmark = True
    validation_error = ""

    if error:
        is_valid_landmark = False
        validation_error = error
    elif landmark_name == "OUT_OF_DOMAIN":
        is_valid_landmark = False
        validation_error = (
            "The image does not contain a valid landmark, landscape, or monument. "
            "Please provide another image."
        )
    elif landmark_name == "Unknown":
        city = state.get("detected_city", "Unknown")
        if not city or city == "Unknown":
            is_valid_landmark = False
            validation_error = "Landmark could not be identified."
    elif confidence < 0.5:
        is_valid_landmark = False
        validation_error = "Low reasoning confidence."
    elif len(candidates) >= 3:
        is_valid_landmark = False
        validation_error = "Too many possible landmarks."

    return {
        "is_valid_landmark": is_valid_landmark,
        "validation_error": validation_error,
        "timings": {
            "validation_ms": round((time.perf_counter() - t0) * 1000, 2)
        }
    }
