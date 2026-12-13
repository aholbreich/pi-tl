import sonarjs from "eslint-plugin-sonarjs";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([{
	files: ["src/**/*.ts"],
	extends: [tseslint.configs.base, sonarjs.configs.recommended],
	languageOptions: {
		parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
	},
	linterOptions: { reportUnusedDisableDirectives: "error" },
	rules: {
		complexity: ["error", 13],
		"max-lines-per-function": ["error", { max: 56, skipBlankLines: true, skipComments: true }],
		"max-params": ["error", 6],
		"@typescript-eslint/no-floating-promises": "error",
		"@typescript-eslint/no-misused-promises": "error",
		"@typescript-eslint/await-thenable": "error",
	},
}, {
	// Terminal key sequences are made of control characters.
	files: ["src/pi/board/input.ts"],
	rules: { "sonarjs/no-control-regex": "off" },
}]);
