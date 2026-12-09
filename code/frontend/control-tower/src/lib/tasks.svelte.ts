// The open tasks, shared by every page: resolving a task removes it from the Tasks page, the Dashboard
// and the organisation pages at once. Kept in memory only, so a page reload brings the tasks back.
import { sampleTasks } from './sampleData.ts';

export const tasks = $state([...sampleTasks]);

export function resolveTask(id: number) {
	const index = tasks.findIndex((task) => task.id === id);
	if (index !== -1) tasks.splice(index, 1);
}
