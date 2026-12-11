import { StringEnum } from "@earendil-works/pi-ai";

/**
 * TypeBox schemas describe tool parameters to Pi and to the LLM provider.
 *
 * We keep common schemas here so each tool definition can stay short.
 */
export const Priority = StringEnum(["low", "medium", "high"] as const);
