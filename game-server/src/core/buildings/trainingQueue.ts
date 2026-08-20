export type TrainingQueue = number[];

export const consumeReadyTraining = (
	queue: TrainingQueue,
	now = Date.now()
): { completed: number; nextReadyAt?: number } => {
	let completed = 0;

	while (queue.length > 0 && queue[0] <= now) {
		queue.shift();
		completed += 1;
	}

	return {
		completed,
		nextReadyAt: queue.length > 0 ? queue[0] : undefined,
	};
};

export const enqueueTraining = (
	queue: TrainingQueue,
	count: number,
	trainingMs: number,
	now = Date.now()
): void => {
	const lastFinishAt = queue.length > 0 ? queue[queue.length - 1] : now;

	for (let index = 0; index < count; index += 1) {
		queue.push(lastFinishAt + trainingMs * (index + 1));
	}
};
