import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  appendEvents,
  createSession,
  endSession,
  eventsUrl,
  getCardProgress,
  getFile,
  getLearnState,
  getReport,
  getRoadmap,
  getSession,
  getStarterFile,
  gradeSession,
  listCoachMessages,
  listJuniorMessages,
  listScenarios,
  listSessions,
  openHint,
  runTests,
  saveCardAnswer,
  saveFile,
  sendCoachMessage,
  sendJuniorMessage,
  submitExplain,
} from './api';
import { mockFetch, noteEvent } from './routes/testUtils';

afterEach(() => {
  vi.unstubAllGlobals();
});

function lastInit(fetchMock: ReturnType<typeof mockFetch>['fetchMock']): { url: string; init: RequestInit | undefined } {
  const [input, init] = fetchMock.mock.calls.at(-1)!;
  return { url: String(input), init };
}

describe('api URLs and bodies', () => {
  it('GETs the list routes without a body', async () => {
    const { fetchMock } = mockFetch({
      'GET /api/scenarios': { body: [{ id: 'toy' }] },
      'GET /api/sessions': { body: [] },
      'GET /api/roadmap': { body: [] },
    });
    await expect(listScenarios()).resolves.toEqual([{ id: 'toy' }]);
    expect(lastInit(fetchMock)).toEqual({ url: '/api/scenarios', init: { method: 'GET' } });
    await expect(listSessions()).resolves.toEqual([]);
    expect(lastInit(fetchMock).url).toBe('/api/sessions');
    await expect(getRoadmap()).resolves.toEqual([]);
    expect(lastInit(fetchMock)).toEqual({ url: '/api/roadmap', init: { method: 'GET' } });
  });

  it('encodes ids in the path and file paths with URLSearchParams', async () => {
    const id = 'a b/c';
    const { fetchMock } = mockFetch({});
    const urls: string[] = [];
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response('{}', { status: 200 });
    });

    await getSession(id);
    await getFile(id, 'src/my file&x=1.js');
    await getStarterFile(id, 'src/a.js');
    await listJuniorMessages(id);
    await getReport(id);

    expect(urls).toEqual([
      '/api/sessions/a%20b%2Fc',
      '/api/sessions/a%20b%2Fc/file?path=src%2Fmy+file%26x%3D1.js',
      '/api/sessions/a%20b%2Fc/starter-file?path=src%2Fa.js',
      '/api/junior/a%20b%2Fc/messages',
      '/api/grader/a%20b%2Fc/report',
    ]);
    expect(eventsUrl(id)).toBe('/api/sessions/a%20b%2Fc/events');
  });

  it('sends JSON bodies with the right method and content type', async () => {
    const { calls, fetchMock } = mockFetch({
      'POST /api/sessions': { body: { session: {} } },
      'PUT /api/sessions/s1/file': { body: { ok: true } },
      'POST /api/sessions/s1/events': { body: { accepted: 1, lastSeq: 9 } },
      'POST /api/sessions/s1/tests': { body: { passed: 1 } },
      'POST /api/sessions/s1/end': { body: { summary: {}, explainBlocks: [] } },
      'POST /api/junior/s1/messages': { body: { prompt: {}, response: {} } },
      'POST /api/grader/s1/explain': { status: 204 },
    });

    await createSession({ scenarioId: 'toy', settings: { unreliable: true } });
    expect(lastInit(fetchMock).init?.headers).toEqual({ 'Content-Type': 'application/json' });
    await saveFile('s1', 'src/a.js', 'x');
    await expect(appendEvents('s1', [noteEvent('hi')])).resolves.toEqual({ accepted: 1, lastSeq: 9 });
    await runTests('s1');
    expect(lastInit(fetchMock).init).toEqual({ method: 'POST' });
    await endSession('s1', 'submitted');
    await sendJuniorMessage('s1', { text: 'why?', contextFiles: ['src/a.js'] });
    await expect(submitExplain('s1', [{ blockId: 'a1:0', answer: 'because' }])).resolves.toBeUndefined();

    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['POST', '/api/sessions', { scenarioId: 'toy', settings: { unreliable: true } }],
      ['PUT', '/api/sessions/s1/file', { path: 'src/a.js', content: 'x' }],
      ['POST', '/api/sessions/s1/events', { events: [noteEvent('hi')] }],
      ['POST', '/api/sessions/s1/tests', undefined],
      ['POST', '/api/sessions/s1/end', { reason: 'submitted' }],
      ['POST', '/api/junior/s1/messages', { text: 'why?', contextFiles: ['src/a.js'] }],
      ['POST', '/api/grader/s1/explain', { answers: [{ blockId: 'a1:0', answer: 'because' }] }],
    ]);
  });
});

describe('gradeSession', () => {
  it('POSTs to the grade route with an encoded id and no body, and returns the summary', async () => {
    const { calls, fetchMock } = mockFetch({
      'POST /api/grader/a%20b/grade': { body: { summary: { sessionId: 'a b' } } },
    });
    await expect(gradeSession('a b')).resolves.toEqual({ summary: { sessionId: 'a b' } });
    expect(lastInit(fetchMock)).toEqual({ url: '/api/grader/a%20b/grade', init: { method: 'POST' } });
    expect(calls[0]?.body).toBeUndefined();
  });

  it('rejects with the server message and status (409, 501, 502, 503)', async () => {
    mockFetch({ 'POST /api/grader/s1/grade': { status: 503, body: { error: 'Model provider unavailable' } } });
    await expect(gradeSession('s1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      message: 'Model provider unavailable',
    });
  });
});

describe('ApiError', () => {
  it('carries the status and the server error message', async () => {
    mockFetch({ 'POST /api/sessions': { status: 409, statusText: 'Conflict', body: { error: 'Run npm install first' } } });
    const error = await createSession({ scenarioId: 'toy' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: 'Run npm install first', name: 'ApiError' });
  });

  it('falls back to the status text when the body has no error', async () => {
    mockFetch({ 'GET /api/sessions': { status: 502, statusText: 'Bad Gateway', body: 'upstream down' } });
    await expect(listSessions()).rejects.toMatchObject({ status: 502, message: 'Bad Gateway' });
  });

  it('still produces a message when there is no status text either', async () => {
    mockFetch({ 'GET /api/sessions': { status: 500 } });
    await expect(listSessions()).rejects.toMatchObject({ status: 500, message: 'Request failed (500)' });
  });
});

describe('coach routes', () => {
  it('GETs the coach messages with an encoded id', async () => {
    const { fetchMock } = mockFetch({ 'GET /api/coach/a%20b/messages': { body: [{ messageId: 'm1' }] } });
    await expect(listCoachMessages('a b')).resolves.toEqual([{ messageId: 'm1' }]);
    expect(lastInit(fetchMock)).toEqual({ url: '/api/coach/a%20b/messages', init: { method: 'GET' } });
  });

  it('POSTs the question as { text } and returns the prompt and response', async () => {
    const reply = { prompt: { messageId: 'u1' }, response: { messageId: 'a1' } };
    const { calls } = mockFetch({ 'POST /api/coach/a%20b/messages': { body: reply } });
    await expect(sendCoachMessage('a b', 'Why?')).resolves.toEqual(reply);
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['POST', '/api/coach/a%20b/messages', { text: 'Why?' }],
    ]);
  });

  it('rejects with the server message and status on a 429', async () => {
    mockFetch({ 'POST /api/coach/s1/messages': { status: 429, body: { error: 'Question limit reached' } } });
    await expect(sendCoachMessage('s1', 'Why?')).rejects.toMatchObject({
      name: 'ApiError',
      status: 429,
      message: 'Question limit reached',
    });
  });
});

describe('learn routes', () => {
  it('GETs the learn state with an encoded id', async () => {
    const state = { playbook: [], scenarioBugs: [], plantedBugs: [] };
    const { fetchMock } = mockFetch({ 'GET /api/learn/a%20b': { body: state } });
    await expect(getLearnState('a b')).resolves.toEqual(state);
    expect(lastInit(fetchMock)).toEqual({ url: '/api/learn/a%20b', init: { method: 'GET' } });
  });

  it('POSTs the hint request as the body and returns the hint and the new state', async () => {
    const reply = { hint: { level: 1, text: 'Look again.' }, state: { playbook: [], scenarioBugs: [], plantedBugs: [] } };
    const { calls } = mockFetch({ 'POST /api/learn/a%20b/hints': { body: reply } });
    await expect(openHint('a b', { target: 'planted', bugId: 'f-1' })).resolves.toEqual(reply);
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['POST', '/api/learn/a%20b/hints', { target: 'planted', bugId: 'f-1' }],
    ]);
  });

  it('rejects with the server message and status on a 409', async () => {
    mockFetch({ 'POST /api/learn/s1/hints': { status: 409, body: { error: 'All hint levels are open' } } });
    await expect(openHint('s1', { target: 'scenario', bugId: 'x' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'All hint levels are open',
    });
  });
});

describe('cards routes', () => {
  it('GETs the progress without a body', async () => {
    const progress = { 'sort-quick': { correct: true, mode: 'quiz', at: '2026-12-01T10:00:00.000Z' } };
    const { fetchMock } = mockFetch({ 'GET /api/cards/progress': { body: progress } });
    await expect(getCardProgress()).resolves.toEqual(progress);
    expect(lastInit(fetchMock)).toEqual({ url: '/api/cards/progress', init: { method: 'GET' } });
  });

  it('PUTs the answer as the body with an encoded card id, and returns the stored mark', async () => {
    const mark = { correct: false, mode: 'study', at: '2026-12-01T10:00:00.000Z' };
    const { calls, fetchMock } = mockFetch({
      'PUT /api/cards/progress/sort-quick': { body: mark },
      'PUT /api/cards/progress/a%20b%2Fc': { body: mark },
    });
    await expect(saveCardAnswer('sort-quick', { mode: 'study', correct: false })).resolves.toEqual(mark);
    expect(lastInit(fetchMock).url).toBe('/api/cards/progress/sort-quick');
    expect(lastInit(fetchMock).init?.headers).toEqual({ 'Content-Type': 'application/json' });
    await saveCardAnswer('a b/c', { mode: 'quiz', correct: true });
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['PUT', '/api/cards/progress/sort-quick', { mode: 'study', correct: false }],
      ['PUT', '/api/cards/progress/a%20b%2Fc', { mode: 'quiz', correct: true }],
    ]);
  });

  it('rejects with the server message and status on a 400 or a 500', async () => {
    mockFetch({
      'PUT /api/cards/progress/Bad': { status: 400, body: { error: 'Invalid card id' } },
      'GET /api/cards/progress': { status: 500, body: { error: 'Cannot read the cards progress file' } },
    });
    await expect(saveCardAnswer('Bad', { mode: 'study', correct: true })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Invalid card id',
    });
    await expect(getCardProgress()).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'Cannot read the cards progress file',
    });
  });
});
