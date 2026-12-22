// Tests for the EXAMPLE house module behind Full house, against an in-memory Housekey instance.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi, cookieHeader, joinAs, makeAdmin, makeCore, ORIGIN, type TestCore, type TestPerson } from '@housekey/testing';
import { CHANGES, dayAt, house, MAX_ANSWER, secondsToMidnight, type AskedState, type HouseState } from '../src/index';

let core: TestCore;
let alice: TestPerson;
let bob: TestPerson;

/** Routes read the real clock; keep it on the test instance's clock, which the jobs use. */
function moveClock(ms: number) {
  core.clock.advance(ms);
  vi.setSystemTime(core.clock.now);
}

async function start(timeZone?: string) {
  core = await makeCore({ modules: [house], ...(timeZone ? { timeZone } : {}) });
  vi.setSystemTime(core.clock.now);
  alice = await joinAs(core, 'Alice');
  bob = await joinAs(core, 'Bob');
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  await start();
});

afterEach(() => {
  vi.useRealTimers();
});

function call(token: string, method: string, path = '', body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { ...cookieHeader(token) };
  if (method !== 'GET') headers.Origin = ORIGIN;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return core.request(`/api/house${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function state(token: string, method = 'GET', path = '', body?: unknown): Promise<HouseState> {
  const res = await call(token, method, path, body);
  expect(res.status).toBe(200);
  return (await res.json()) as HouseState;
}

const hello = (person: TestPerson, locale = 'en') => state(person.token, 'POST', '/hello', { locale });
const asked = async (token: string, text: string) => (await state(token, 'PUT', '/question', { text })) as AskedState;
const find = (s: HouseState, name: string) => s.people.find((p) => p.name === name)!;

describe('house module', () => {
  it('shows everyone, and lights a window only once that person opens the app', async () => {
    expect((await state(alice.token)).people.every((p) => !p.lit)).toBe(true);
    await hello(bob);
    const house = await state(alice.token);
    expect(find(house, 'Bob')).toMatchObject({ lit: true, today: true });
    expect(find(house, 'Alice').lit).toBe(false);
    expect(house.people[0]!.name).toBe('Bob');
  });

  it('keeps answers hidden until you have answered yourself', async () => {
    const { day } = await state(bob.token, 'PUT', '/answer', { text: ' A worm ', day: (await state(bob.token)).day });
    const before = await state(alice.token);
    expect(before.answers).toBeNull();
    expect(JSON.stringify(before)).not.toContain('A worm');
    expect(find(before, 'Bob').answered).toBe(true);
    const after = await state(alice.token, 'PUT', '/answer', { text: 'The dog', day });
    expect(after.answers!.map((a) => a.text).sort()).toEqual(['A worm', 'The dog']);
    expect(after.myAnswer).toBe('The dog');
  });

  it('refuses empty, too long and outdated answers', async () => {
    const { day } = await state(alice.token);
    for (const text of ['', '   ', 'x'.repeat(MAX_ANSWER + 1), 5, null]) {
      expect((await call(alice.token, 'PUT', '/answer', { text, day })).status).toBe(400);
    }
    expect((await call(alice.token, 'PUT', '/answer', { text: 'Hi', day: '2001-01-01' })).status).toBe(409);
  });

  it('saves only known window decorations, and only for a window that is lit', async () => {
    const early = await call(alice.token, 'PUT', '/window', { thing: 'cat', light: 'mint' });
    expect(early.status).toBe(409);
    expect(await early.json()).toMatchObject({ error: 'no_window' });
    expect(find(await state(alice.token), 'Alice').lit).toBe(false);
    await hello(alice);
    const house = await state(alice.token, 'PUT', '/window', { thing: 'cat', light: 'mint' });
    expect(find(house, 'Alice')).toMatchObject({ thing: 'cat', light: 'mint' });
    expect((await call(alice.token, 'PUT', '/window', { thing: '<img>', light: 'mint' })).status).toBe(400);
    expect((await call(alice.token, 'PUT', '/window', null)).status).toBe(400);
  });

  it('lets only the admin or someone with house.ask choose the question, which clears the answers', async () => {
    const grandma = await joinAs(core, 'Grandma', { permissions: ['house.ask'] });
    const { day } = await state(alice.token);
    await state(alice.token, 'PUT', '/answer', { text: 'Old', day });
    expect((await call(bob.token, 'PUT', '/question', { text: 'Mine?' })).status).toBe(403);
    const house = await state(grandma.token, 'PUT', '/question', { text: 'Soup or salad?' });
    expect(house.question).toBe('Soup or salad?');
    expect((await state(alice.token)).myAnswer).toBeNull();
    const admin = await makeAdmin(core);
    expect((await state(admin.token, 'PUT', '/question', { text: 'Tea?' })).question).toBe('Tea?');
  });

  it('leaves out disabled people', async () => {
    const admin = await makeAdmin(core);
    const bobId = find(await state(alice.token), 'Bob').id;
    const res = await adminApi(core, admin, 'POST', `/people/${bobId}/disable`, {});
    expect(res.ok).toBe(true);
    expect((await state(alice.token)).people.map((p) => p.name)).not.toContain('Bob');
  });

  it('needs a session', async () => {
    expect((await core.request('/api/house')).status).toBe(401);
  });

  it('lights nobody while the admin views the app as someone', async () => {
    const admin = await makeAdmin(core, 'Admin');
    expect((await adminApi(core, admin, 'POST', '/view-as', { personId: bob.personId })).status).toBe(200);
    expect(find(await state(admin.token), 'Bob').lit).toBe(false);
    const res = await call(admin.token, 'POST', '/hello', { locale: 'en' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'view_as_read_only' });
    expect(find(await state(alice.token), 'Bob').lit).toBe(false);
    expect(core.published).toEqual([]);
  });

  it('tells every open app about a change, but not about a second visit on the same day', async () => {
    const socket = await core.live.connect(bob);
    socket.subscribe(CHANGES);
    await hello(alice);
    await hello(alice);
    // The starting window comes from the person's random id, so pick a thing it can't already have.
    const thing = find(await state(alice.token), 'Alice').thing === 'cake' ? 'lamp' : 'cake';
    await state(alice.token, 'PUT', '/window', { thing, light: 'rose' });
    await state(alice.token, 'PUT', '/window', { thing, light: 'rose' });
    const { day } = await state(alice.token);
    await state(alice.token, 'PUT', '/answer', { text: 'Pancakes', day });
    const event = { topic: CHANGES, data: { id: alice.personId } };
    expect(socket.frames).toEqual([{ topic: CHANGES, reset: true }, event, event, event]);
  });

  it('notifies the others who turned notifications on when someone joins, in the language of their app', async () => {
    await hello(alice);
    await hello(bob, 'nl');
    const alicePhone = await core.push.subscribe(alice);
    const bobPhone = await core.push.subscribe(bob);
    const grandma = await joinAs(core, 'Grandma');
    const grandmaPhone = await core.push.subscribe(grandma);
    await hello(grandma);
    await hello(grandma);
    expect(await alicePhone.received()).toEqual([expect.objectContaining({ title: 'Grandma joined', body: 'Their light is on in Full house.' })]);
    expect(await bobPhone.received()).toEqual([expect.objectContaining({ title: 'Grandma doet mee' })]);
    expect(await grandmaPhone.received()).toEqual([]);
    expect(JSON.stringify(await alicePhone.received())).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('starts a new day at midnight in the instance time zone, clearing answers and telling open apps', async () => {
    await start('Europe/Amsterdam');
    // 23:58 in Amsterdam on 1 January, 22:58 UTC.
    moveClock(Date.UTC(2026, 0, 1, 22, 58) - core.clock.now);
    await core.jobs.tick();
    expect((await state(alice.token)).day).toBe('2026-01-01');
    await state(alice.token, 'PUT', '/answer', { text: 'Late', day: '2026-01-01' });
    const socket = await core.live.connect(bob);
    socket.subscribe(CHANGES);
    moveClock(3 * 60_000);
    expect(await core.jobs.tick()).toContain('house/new-day');
    const house = await state(alice.token);
    expect(house.day).toBe('2026-01-02');
    expect(house.myAnswer).toBeNull();
    expect(socket.frames).toContainEqual({ topic: CHANGES, data: { day: '2026-01-02' } });
  });

  it("follows UTC until the job has seen the instance's time zone", async () => {
    await start('Pacific/Auckland');
    moveClock(Date.UTC(2026, 0, 1, 12) - core.clock.now);
    expect((await state(alice.token)).day).toBe('2026-01-01');
    await core.jobs.tick();
    expect((await state(alice.token)).day).toBe('2026-01-02');
  });

  it("tells those who haven't answered yet that today's question is up", async () => {
    await start('Europe/Amsterdam');
    moveClock(Date.UTC(2026, 0, 1, 7) - core.clock.now);
    await core.jobs.tick();
    await hello(alice);
    await hello(bob);
    const alicePhone = await core.push.subscribe(alice);
    const bobPhone = await core.push.subscribe(bob);
    await state(alice.token, 'PUT', '/answer', { text: 'Early', day: '2026-01-01' });
    // 09:00 in Amsterdam.
    moveClock(60 * 60_000);
    expect(await core.jobs.tick()).toContain('house/question');
    expect(await alicePhone.received()).toEqual([]);
    expect(await bobPhone.received()).toEqual([expect.objectContaining({ title: 'Today’s question is up', tag: 'house.question' })]);
  });

  it('announces an own question once a day, only until midnight, and tells the asker whether it did', async () => {
    await start('Europe/Amsterdam');
    // 22:30 in Amsterdam.
    moveClock(Date.UTC(2026, 0, 1, 21, 30) - core.clock.now);
    await core.jobs.tick();
    await hello(alice);
    await hello(bob);
    const bobPhone = await core.push.subscribe(bob);
    const admin = await makeAdmin(core);
    expect(await asked(admin.token, 'Tea or coffee?')).toMatchObject({ question: 'Tea or coffee?', announced: true });
    expect(await asked(admin.token, 'Tea or coffee? Or juice?')).toMatchObject({ question: 'Tea or coffee? Or juice?', announced: false });
    expect(await bobPhone.received()).toEqual([expect.objectContaining({ tag: 'house.question' })]);
    const sent = core.notified.filter((n) => n.notification.tag === 'house.question');
    expect(sent.map((n) => n.notification.ttl)).toEqual([90 * 60]);
    moveClock(2 * 3600_000);
    await core.jobs.tick();
    expect((await asked(admin.token, 'A new day, a new question?')).announced).toBe(true);
    expect(await bobPhone.received()).toHaveLength(2);
  });

  it('works out the calendar day in a time zone', () => {
    const late = Date.UTC(2026, 5, 30, 23, 30);
    expect(dayAt(late, 'UTC')).toBe('2026-06-30');
    expect(dayAt(late, 'Europe/Amsterdam')).toBe('2026-07-01');
    expect(dayAt(late, 'America/New_York')).toBe('2026-06-30');
    expect(dayAt(late, 'Not/AZone')).toBe('2026-06-30');
    expect(secondsToMidnight(late, 'UTC')).toBe(30 * 60);
    expect(secondsToMidnight(late, 'Europe/Amsterdam')).toBe(22 * 3600 + 30 * 60);
  });
});
