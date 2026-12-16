import { newTasks } from "../capture/new-tasks.js";
import { NEW_TASK_KEY } from "../shared/keys.js";
import type { SlashCommand } from "./types.js";

/** Create a task without opening the board; offers to initialize a missing ledger first. */
export const newTaskCommand: SlashCommand = {
	name: "tl-new",
	description: "Create a new task ledger task",
	shortcut: { key: NEW_TASK_KEY, description: "New Task Ledger task" },
	handler: async (deps, _args, ctx) => {
		await newTasks(deps, ctx);
	},
};
