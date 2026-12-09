export const sceneOutcomes = ["success", "failure"];

export function validSceneResults(results, targets) {
  return (
    results === undefined ||
    (results &&
      typeof results === "object" &&
      !Array.isArray(results) &&
      Object.entries(results).every(
        ([outcome, route]) =>
          sceneOutcomes.includes(outcome) &&
          route &&
          (route.kind === "return"
            ? route.id === undefined
            : typeof route.id === "string" &&
              Object.hasOwn(targets, route.kind) &&
              targets[route.kind](route.id)),
      ))
  );
}

export function setSceneResult(row, outcome, route) {
  if (route) (row.sceneResult ??= {})[outcome] = route;
  else if (row.sceneResult) {
    delete row.sceneResult[outcome];
    if (!Object.keys(row.sceneResult).length) delete row.sceneResult;
  }
}

export function sceneResultValue(route) {
  if (!route) return "";
  return route.kind === "return" ? "return" : route.kind + ":" + route.id;
}

export function parseSceneResult(value) {
  if (!value) return undefined;
  if (value === "return") return { kind: "return" };
  const separator = value.indexOf(":");
  return { kind: value.slice(0, separator), id: value.slice(separator + 1) };
}
