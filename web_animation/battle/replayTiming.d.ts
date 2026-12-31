export function playbackBattle<T extends { events: { time: number }[] } | null>(battle: T): T;
