const PRESETS = [
	{ name: "Compact", width: 80, maxHeight: "80%" },
	{ name: "Wide", width: 120, maxHeight: "90%" },
	{ name: "Split", width: 160, maxHeight: "90%" },
] as const;

type Preset = (typeof PRESETS)[number];

/** Only an explicit choice overrides automatic sizing. Keep it local to the extension and session. */
const choices = new WeakMap<object, { sessionId: string; preset: Preset }>();

export class BoardLayout {
	private columns: number = PRESETS[0].width;
	terminal: { columns: number; rows: number } | undefined;

	constructor(private readonly owner: object = {}, private readonly sessionId = "") {}

	get preset(): Preset {
		const columns = this.terminal?.columns ?? this.columns;
		const choice = choices.get(this.owner);
		if (choice?.sessionId === this.sessionId && choice.preset.width <= columns) return choice.preset;
		return PRESETS.filter(preset => preset.width <= columns).at(-1) ?? PRESETS[0];
	}

	cycle(): void {
		const next = PRESETS[PRESETS.indexOf(this.preset) + 1];
		const preset = next && next.width <= (this.terminal?.columns ?? this.columns) ? next : PRESETS[0];
		if (preset !== this.preset) choices.set(this.owner, { sessionId: this.sessionId, preset });
	}

	resize(width: number): void {
		this.columns = width;
	}

	/** Compact details have their own fixed viewport. Lists must fit the actual overlay. */
	heightFor(details: boolean): number | undefined {
		if (details ? this.preset === PRESETS[0] : !this.terminal) return undefined;
		return Math.floor((this.terminal?.rows ?? 40) * parseInt(this.preset.maxHeight, 10) / 100);
	}
}
