import { StringEnum } from "@earendil-works/pi-ai";
import { Type } from "typebox";

/** Agent guidance shared by the create and refine parameter schemas. */
export const DESCRIPTION_RULE = "Markdown without ## headings (use ### or lists)";

export const Priority = StringEnum(["low", "medium", "high"] as const);

export const TaskId = Type.String({ description: "Task ID, e.g. task-a1b" });
export const TextList = (description: string) => Type.Optional(Type.Array(Type.String(), { description }));

export const NewTask = Type.Object({
	title: Type.String({ description: "Task title" }),
	description: Type.Optional(Type.String({ description: DESCRIPTION_RULE })),
	priority: Type.Optional(Priority),
	type: Type.Optional(Type.String({ description: "Task type, e.g. task, bug, chore" })),
	tags: TextList("Tags"),
	references: TextList("Files or URLs"),
	depends_on: TextList("Prerequisite task IDs, or #N for the Nth task of this batch"),
});
