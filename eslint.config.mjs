import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([{
	files: ["extensions/**/*.ts"],
	extends: [tseslint.configs.base],
	languageOptions: {
		parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
	},
	rules: {
		"@typescript-eslint/no-floating-promises": "error",
		"@typescript-eslint/no-misused-promises": "error",
		"@typescript-eslint/await-thenable": "error",
	},
}]);
