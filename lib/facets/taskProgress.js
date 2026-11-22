// Each task has equal weight, including pending and missed work.
export function taskProgress(tasks = []) {
  const groups = new Map();
  const counts = { total: 0, completed: 0, half: 0, missed: 0, pending: 0 };
  const percent = group => {
    if (!group.total) return 0;
    if (group.completed === group.total) return 100;
    return Math.min(99, Math.round((100 * group.completed + 50 * group.half) / group.total));
  };
  for (const task of tasks) {
    const status = ['completed', 'half', 'missed'].includes(task.status) ? task.status : 'pending';
    const id = task.facetId || 'unassigned';
    let group = groups.get(id);
    if (!group) {
      group = { facetId: id, facetName: task.facetName || 'Sin asignar', total: 0,
        completed: 0, half: 0, missed: 0, pending: 0, elements: new Map() };
      groups.set(id, group);
    }
    counts.total++;
    counts[status]++;
    group.total++;
    group[status]++;
    if (task.elementId) {
      const element = group.elements.get(task.elementId) || { total: 0, completed: 0, half: 0 };
      element.total++;
      if (status === 'completed' || status === 'half') element[status]++;
      group.elements.set(task.elementId, element);
    }
  }
  return { ...counts, evaluatedCount: counts.total - counts.pending, overallCommitmentScore: percent(counts),
    facetBreakdown: Array.from(groups.values(), ({ elements, ...group }) => ({
      ...group, evaluated: group.total - group.pending, commitmentScore: percent(group),
      elementProgress: Object.fromEntries(Array.from(elements, ([id, value]) => [id, percent(value)])),
    })) };
}
