import { expect, it } from 'vitest';
import { normalizeExtensionPayload, synthesizeTaskWithGroq } from '@/lib/groq/campusSynthesizer';
import { requestedCalendarDay } from '@/lib/groq/dashboardAssistant';
import { getEvaluatedTasksMap, upsertEvaluatedTasks, getCampusStatusAndEvaluatedTasks, saveCampusSnapshot, saveCampusSyncFailure, saveCampusDeltaHeartbeat } from '@/lib/campus/storage';
import { getCollectionArray } from '@/lib/dev/adapter';
import { buildIcsCalendarFeed, computeBidirectionalCalendarPlan } from '@/lib/calendar/twoWaySync';
import { taskProgress } from '@/lib/facets/taskProgress';

it('includes every task in progress and aggregates by task count', () => {
  const task = (status, facetId = 'a', elementId = 'x') => ({ status, facetId, elementId });
  expect(taskProgress([]).overallCommitmentScore).toBe(0);
  const tasks = [task('completed'), task('pending'), task('half', 'a', 'y'), task('missed', 'b')];
  const stats = taskProgress(tasks);
  expect(stats.overallCommitmentScore).toBe(38);
  expect(stats.facetBreakdown[0]).toMatchObject({ commitmentScore: 50, elementProgress: { x: 50, y: 50 } });
  tasks[1].status = 'completed';
  expect(taskProgress(tasks).facetBreakdown[0].elementProgress.x).toBe(100);
});

it('uses Madrid calendar days across midnight, DST and Friday boundaries', () => {
  const now = new Date('2026-03-28T23:30:00Z');
  expect(requestedCalendarDay('mañana por la mañana', now)).toBe('2026-03-30');
  expect(requestedCalendarDay('el viernes', now)).toBe('2026-04-03');
  expect(requestedCalendarDay('el 14/12/2026', now)).toBe('2026-12-14');
});

it('exports the task interval and keeps an all-day task on its civil day', () => {
  const base = { id: 'one', title: 'Examen', dueDate: '2026-07-02', date: '2026-07-02' };
  const timed = { ...base, id: 'two', startIso: '2026-07-02T00:30:00+02:00', endIso: '2026-07-02T02:00:00+02:00' };
  const plan = computeBidirectionalCalendarPlan([], [base, timed]);
  expect(plan.toExportCreate[0].payload.start).toEqual({ date: '2026-07-02' });
  expect(plan.toExportCreate[0].payload.end).toEqual({ date: '2026-07-03' });
  expect(plan.toExportCreate[1].payload.start.dateTime).toBe('2026-07-01T22:30:00.000Z');
  expect(plan.toExportCreate[1].payload.end.dateTime).toBe('2026-07-02T00:00:00.000Z');
  expect(buildIcsCalendarFeed([base, timed])).toContain('DTSTART;VALUE=DATE:20260702');
});

it('imports over 100 activities once, including undated quizzes, and repairs stale state', async () => {
  const uid = 'fixture-campus-import';
  const courses = [{ id: 1, fullname: 'Álgebra' }, { id: 2, fullname: 'Geometría' }];
  const courseTasks = Array.from({ length: 105 }, (_, i) => ({
    courseId: 1 + i % 2, title: 'Test', type: 'quiz', url: 'https://campus.test/mod/quiz/view.php?id=' + i,
  }));
  const normalized = normalizeExtensionPayload({ courses, courseTasks, timelineEvents: [courseTasks[0]] });
  expect(normalized.tasks).toHaveLength(105);
  const evaluated = await Promise.all(normalized.tasks.map(t => synthesizeTaskWithGroq(t, [], { apiKey: '' })));
  await upsertEvaluatedTasks(uid, evaluated);
  await upsertEvaluatedTasks(uid, evaluated, await getEvaluatedTasksMap(uid));
  expect(Object.keys(await getEvaluatedTasksMap(uid))).toHaveLength(105);
  const tasks = getCollectionArray('tasks_' + uid);
  expect(tasks).toHaveLength(105);
  expect(tasks.every(t => t.elementName === t.courseName && t.elementId && !t.dueDate)).toBe(true);
  expect(getCollectionArray('facetas_' + uid)[0].elements).toHaveLength(2);
  await saveCampusSnapshot(uid, normalized);
  await saveCampusSyncFailure(uid, { status: 'ERROR' });
  await saveCampusDeltaHeartbeat(uid);
  const status = await getCampusStatusAndEvaluatedTasks(uid);
  expect(status.syncStatus).toMatchObject({ status: 'OK', isStale: false });
  expect(status.evaluatedTasks).toHaveLength(105);
});
