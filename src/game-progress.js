// Store scene IDs so rearranging the project's scene list does not move a saved player.
export function captureScene(session, time) {
  if (!session) return null;
  const id = (i) => session.scenes[i]?.id;
  return {
    scene: id(session.i),
    first: id(session.first),
    last: id(session.last),
    unlocked: id(session.unlocked),
    progress: Object.fromEntries(
      session.scenes.map((s, i) => [s.id, session.progress[i]]),
    ),
    heat: session.heat,
    blocked: session.blocked,
    done: session.done,
    resting: session.resting,
    time,
  };
}
export function restoreScene(session, saved) {
  const i = (id) => session.scenes.findIndex((s) => s.id === id);
  if (
    !saved ||
    i(saved.first) !== session.first ||
    i(saved.last) !== session.last
  )
    return false;
  const index = i(saved.scene),
    unlocked = i(saved.unlocked);
  if (index < session.first || unlocked < index || unlocked > session.last)
    return false;
  const clamp = (n) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);
  session.progress = session.scenes.map((s) => clamp(saved.progress?.[s.id]));
  Object.assign(session, {
    i: index,
    unlocked,
    heat: clamp(saved.heat),
    blocked: !!saved.blocked,
    done: !!saved.done,
    resting: !!saved.resting,
  });
  return true;
}
