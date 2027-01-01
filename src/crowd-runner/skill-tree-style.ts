import type { SkillNode } from "./skill-tree";

export const SKILL_BRANCH_COLORS: Record<SkillNode["branch"], string> = {
	core: "#ffe27a",
	squad: "#39e08a",
	ballistics: "#7fe3ff",
	fortune: "#c084fc",
};

export const SKILL_BRANCH_LABELS: Record<SkillNode["branch"], string> = {
	core: "Core",
	squad: "Squad",
	ballistics: "Ballistics",
	fortune: "Fortune",
};
