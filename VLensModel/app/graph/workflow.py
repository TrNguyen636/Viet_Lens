from langgraph.graph import StateGraph, END

from app.graph.state import AgentState
from app.graph.nodes.vision_node import vision_node
from app.graph.nodes.validation_node import validation_node
from app.graph.nodes.response_node import response_node


# =========================================================
# MAIN AGENT WORKFLOW (3 CORE NODES)
# =========================================================

def build_workflow():
    workflow = StateGraph(AgentState)

    workflow.add_node("vision_node", vision_node)
    workflow.add_node("validation_node", validation_node)
    workflow.add_node("response_node", response_node)

    workflow.set_entry_point("vision_node")
    workflow.add_edge("vision_node", "validation_node")
    workflow.add_edge("validation_node", "response_node")
    workflow.add_edge("response_node", END)

    return workflow.compile()


compiled_workflow = build_workflow()


def run_agent_workflow(state: AgentState):
    print("\n===================================")
    print(" STARTING AGENT WORKFLOW (LANGGRAPH) ")
    print("===================================\n")

    return compiled_workflow.invoke(state)
