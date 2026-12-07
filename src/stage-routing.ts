import type { StepIndex } from "./types";

// Index 1 is retained only as a compatibility group for the passport pipeline.
export const visibleStages = [0, 2, 3] as const;
export const stagePaths: Record<StepIndex,string> = {0:"/trip",1:"/documents",2:"/documents",3:"/review"};
export function stageForPath(path:string): StepIndex | null {
  if (path === "/applicant" || path === "/documents") return 2;
  if (path === "/trip") return 0;
  if (path === "/review") return 3;
  return null;
}
/** Route only: never put application values or snapshots into URL/history state. */
export function writeStage(stage:StepIndex,replace=false): void {
  const path=stagePaths[stage];
  if(location.pathname===path&&!location.search&&!location.hash)return;
  if(replace)history.replaceState(null,"",path);
  else history.pushState(null,"",path);
}
