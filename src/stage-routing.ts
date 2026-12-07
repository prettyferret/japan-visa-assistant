import type { StepIndex } from "./types";

// Index 1 is retained only as a compatibility group for the passport pipeline.
export const visibleStages = [0, 2, 3] as const;
const routes = {0:"/trip",1:"/documents",2:"/documents",3:"/review"} as const;
export const stagePaths = {
  0: `${import.meta.env.BASE_URL}#${routes[0]}`,
  1: `${import.meta.env.BASE_URL}#${routes[1]}`,
  2: `${import.meta.env.BASE_URL}#${routes[2]}`,
  3: `${import.meta.env.BASE_URL}#${routes[3]}`,
};
export function currentStage(): StepIndex {
  const path = location.hash ? location.hash.slice(1) : location.pathname;
  if (path === "/applicant" || path === routes[2]) return 2;
  if (path === routes[3]) return 3;
  return 0;
}
/** Route only: never put application values or snapshots into URL/history state. */
export function writeStage(stage:StepIndex,replace=false): void {
  const path=stagePaths[stage];
  if(location.pathname+location.search+location.hash===path)return;
  if(replace)history.replaceState(null,"",path);
  else history.pushState(null,"",path);
}
