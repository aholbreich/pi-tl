/** Work the developer asks the agent to do on a task. */
export type WorkflowAction = "implement" | "refine" | "review" | "plan";

/** Changes the developer makes to a task directly; the board reopens afterwards. */
export type LifecycleAction = "cancel" | "remove" | "edit" | "edit-body" | "answer";
