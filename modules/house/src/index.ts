// EXAMPLE module for the Full house app: every person has a window in the house, and everyone
// answers one question a day. Copy it as a starting point for your own module.
import { defineModule, hkPerson, type HkDb, type JobContext, type ModuleContext } from '@housekey/core';
import { and, asc, eq, isNull, ne, notInArray, or, sql, type SQL } from '@housekey/core/drizzle';
import { integer, sqliteTable, text } from '@housekey/core/drizzle/sqlite-core';

/** What can stand in a window. The app draws each of these. */
export const THINGS = ['lamp', 'plant', 'cat', 'guitar', 'books', 'balloon', 'cake', 'telescope'] as const;
/** The colours a window can glow in. */
export const LIGHTS = ['sun', 'peach', 'rose', 'mint', 'sky', 'violet'] as const;
export const MAX_ANSWER = 200;
export const MAX_QUESTION = 140;
/** When the people who turned notifications on hear that today's question is up, in the instance time zone. */
export const QUESTION_AT = '09:00';
/** The live topic the app listens to: something in the house changed, load it again. */
export const CHANGES = 'house.changes';

type Thing = (typeof THINGS)[number];
type Light = (typeof LIGHTS)[number];
type Locale = 'en' | 'nl';

const windows = sqliteTable('house_window', {
  personId: text('person_id').primaryKey(),
  firstSeen: integer('first_seen').notNull(),
  lastDay: text('last_day').notNull(),
  thing: text('thing').$type<Thing>().notNull(),
  light: text('light').$type<Light>().notNull(),
  /** The language of the person's app, for the notifications they get. */
  locale: text('locale').$type<Locale>().notNull(),
});

const answers = sqliteTable('house_answer', {
  personId: text('person_id').primaryKey(),
  day: text('day').notNull(),
  body: text('body').notNull(),
});

const questions = sqliteTable('house_question', {
  day: text('day').primaryKey(),
  body: text('body').notNull(),
});

/** `timeZone` (the instance's, copied by the job), `day` (the last day the job started) and `asked` (the last day an own question was announced). */
const meta = sqliteTable('house_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export interface Neighbour {
  id: string;
  name: string;
  /** Opened the app at least once. */
  lit: boolean;
  /** Opened the app today. Deliberately no time: the house should never feel like tracking. */
  today: boolean;
  answered: boolean;
  thing: Thing;
  light: Light;
}

export interface HouseState {
  /** Calendar day in the instance time zone, `YYYY-MM-DD`. */
  day: string;
  /** Today's own question of the admin or someone with `house.ask`, or null to use the app's list. */
  question: string | null;
  /** In the order people first opened the app; people who haven't yet come last. */
  people: Neighbour[];
  myAnswer: string | null;
  /** Null until you have answered yourself. */
  answers: { id: string; text: string }[] | null;
}

/** The answer to asking today's question. */
export interface AskedState extends HouseState {
  /** Whether the others were told; only the first question of a day is announced. */
  announced: boolean;
}

const TEXTS = {
  en: {
    joined: (name: string) => `${name} joined`,
    joinedBody: 'Their light is on in Full house.',
    question: 'Today’s question is up',
    questionBody: 'Answer it, then read what the others said.',
  },
  nl: {
    joined: (name: string) => `${name} doet mee`,
    joinedBody: 'Het licht is aan in Full house.',
    question: 'De vraag van vandaag staat klaar',
    questionBody: 'Geef je antwoord en lees wat de anderen zeiden.',
  },
} as const;

function pick<T>(list: readonly T[], seed: string): T {
  let n = 0;
  for (const char of seed) n = (n * 31 + char.codePointAt(0)!) >>> 0;
  return list[n % list.length]!;
}

/** A trimmed, non-empty text of at most `max` characters, or null. */
function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed !== '' && [...trimmed].length <= max ? trimmed : null;
}

async function readFields(c: ModuleContext): Promise<Record<string, unknown>> {
  const input = await c.readJson<unknown>({ maxBytes: 4096 });
  return input !== null && typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

const calendars = new Map<string, Intl.DateTimeFormat>();

/** The calendar day at `ms` in `timeZone`, `YYYY-MM-DD`; UTC for a zone this runtime doesn't know. */
export function dayAt(ms: number, timeZone: string): string {
  let calendar = calendars.get(timeZone);
  if (!calendar) {
    try {
      calendar = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      return dayAt(ms, 'UTC');
    }
    calendars.set(timeZone, calendar);
  }
  const parts = Object.fromEntries(calendar.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Today in the instance time zone. Routes get no time zone from Housekey, so the job copies it into
 * this module's own table; until the job first runs (within a minute of the first deploy, or never
 * on a `wrangler dev` without its cron trigger), days follow UTC.
 */
async function instanceZone(db: HkDb): Promise<string> {
  const [zone] = await db.orm.select({ value: meta.value }).from(meta).where(eq(meta.key, 'timeZone'));
  return zone?.value ?? 'UTC';
}

async function today(db: HkDb): Promise<string> {
  return dayAt(Date.now(), await instanceZone(db));
}

/** Seconds from `ms` to the next midnight in `timeZone` (an hour off on the night the clocks change). */
export function secondsToMidnight(ms: number, timeZone: string): number {
  let parts: Record<string, string>;
  try {
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    parts = Object.fromEntries(clock.formatToParts(ms).map((p) => [p.type, p.value]));
  } catch {
    return secondsToMidnight(ms, 'UTC');
  }
  return 86_400 - (Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second));
}

/** The windows of active people that match `where`, grouped by the language of their app. */
async function audience(db: HkDb, where?: SQL): Promise<Map<Locale, string[]>> {
  const rows = await db.orm
    .select({ id: windows.personId, locale: windows.locale })
    .from(windows)
    .innerJoin(hkPerson, eq(hkPerson.id, windows.personId))
    .where(and(isNull(hkPerson.disabledAt), where));
  const groups = new Map<Locale, string[]>();
  for (const row of rows) {
    const locale = row.locale === 'nl' ? 'nl' : 'en';
    groups.set(locale, [...(groups.get(locale) ?? []), row.id]);
  }
  return groups;
}

/**
 * How long a push service keeps a question notification for a phone that is off: six hours (one that
 * arrives in the evening, after a phone was off all day, is noise), and never past midnight, when the
 * question ends.
 */
function questionTtl(ms: number, timeZone: string): number {
  return Math.min(6 * 3600, secondsToMidnight(ms, timeZone));
}

/** Tells the people who turned notifications on that a question is waiting; one tag, so a newer one replaces it. */
async function announceQuestion(ctx: Pick<JobContext, 'db' | 'notify'>, day: string, ttl: number, except?: string): Promise<void> {
  const answered = ctx.db.orm.select({ id: answers.personId }).from(answers).where(eq(answers.day, day));
  const groups = await audience(ctx.db, and(notInArray(windows.personId, answered), except ? ne(windows.personId, except) : undefined));
  await Promise.all(
    [...groups].map(([locale, people]) =>
      ctx.notify({ title: TEXTS[locale].question, body: TEXTS[locale].questionBody, tag: 'house.question', to: { people }, ttl }),
    ),
  );
}

async function readHouse(c: ModuleContext, day: string): Promise<HouseState> {
  const { orm } = c.db;
  const [rows, given, [question]] = await Promise.all([
    orm
      .select({
        id: hkPerson.id,
        name: hkPerson.name,
        firstSeen: windows.firstSeen,
        lastDay: windows.lastDay,
        thing: windows.thing,
        light: windows.light,
      })
      .from(hkPerson)
      .leftJoin(windows, eq(windows.personId, hkPerson.id))
      .where(isNull(hkPerson.disabledAt))
      .orderBy(sql`${windows.firstSeen} IS NULL`, asc(windows.firstSeen), asc(hkPerson.name), asc(hkPerson.id)),
    orm.select({ id: answers.personId, text: answers.body }).from(answers).where(eq(answers.day, day)),
    orm.select({ body: questions.body }).from(questions).where(eq(questions.day, day)),
  ]);
  const here = new Set(rows.map((r) => r.id));
  const visible = given.filter((a) => here.has(a.id));
  const answered = new Set(visible.map((a) => a.id));
  return {
    day,
    question: question?.body ?? null,
    people: rows.map((r) => ({
      id: r.id,
      name: r.name,
      lit: r.firstSeen !== null,
      today: r.lastDay === day,
      answered: answered.has(r.id),
      thing: r.thing ?? pick(THINGS, r.id),
      light: r.light ?? 'sun',
    })),
    myAnswer: visible.find((a) => a.id === c.person.id)?.text ?? null,
    answers: answered.has(c.person.id) ? visible : null,
  };
}

export const house = defineModule({
  id: 'house',
  name: 'Full house',
  permissions: [
    {
      id: 'house.ask',
      label: { en: 'Ask today’s question', nl: 'De vraag van vandaag stellen' },
      description: {
        en: 'Replace the question of the day with their own.',
        nl: 'De vraag van de dag vervangen door een eigen vraag.',
      },
    },
  ],
  // Everyone in the house sees everyone's window, so every change goes to everyone signed in; the
  // app loads the house again, and the server decides which answers each person may read.
  live: {
    topics: [{ id: CHANGES, permission: 'signed-in', description: { en: 'Someone joined, came by, decorated, answered or asked; or a new day began.', nl: 'Iemand deed mee, kwam langs, richtte in, antwoordde of vroeg iets; of er begon een nieuwe dag.' } }],
  },
  jobs: [
    {
      // Every minute, so a new day starts at midnight in the instance time zone; mostly an update that changes nothing.
      id: 'new-day',
      every: 1,
      run: async (ctx) => {
        const day = dayAt(ctx.now, ctx.timeZone);
        const changed = await ctx.db.orm
          .insert(meta)
          .values([
            { key: 'timeZone', value: ctx.timeZone },
            { key: 'day', value: day },
          ])
          .onConflictDoUpdate({ target: meta.key, set: { value: sql`excluded.value` }, setWhere: sql`${meta.value} <> excluded.value` })
          .returning({ key: meta.key });
        if (changed.length === 0) return;
        // Answers and own questions are kept for one day.
        await ctx.db.batch([ctx.db.orm.delete(answers).where(ne(answers.day, day)), ctx.db.orm.delete(questions).where(ne(questions.day, day))]);
        ctx.publish(CHANGES, { day });
      },
    },
    {
      id: 'question',
      at: QUESTION_AT,
      run: async (ctx) => {
        const [question] = await ctx.db.orm.select({ value: meta.value }).from(meta).where(eq(meta.key, 'day'));
        await announceQuestion(ctx, question?.value ?? dayAt(ctx.now, ctx.timeZone), questionTtl(ctx.now, ctx.timeZone));
      },
    },
  ],
  migrations: [
    {
      id: '0001_init',
      sql: `CREATE TABLE house_window (
  person_id TEXT PRIMARY KEY NOT NULL REFERENCES hk_person(id) ON DELETE CASCADE,
  first_seen INTEGER NOT NULL,
  last_day TEXT NOT NULL,
  thing TEXT NOT NULL,
  light TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en'
);
--> statement-breakpoint
CREATE TABLE house_answer (
  person_id TEXT PRIMARY KEY NOT NULL REFERENCES hk_person(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  body TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE house_question (
  day TEXT PRIMARY KEY NOT NULL,
  body TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE house_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);`,
    },
  ],
  routes(r) {
    r.get('/', { permission: 'signed-in' }, async (c) => c.json(await readHouse(c, await today(c.db))));

    // Separate from the GET, because GET handlers must not write: otherwise an admin who views the
    // app as someone would light that person's window.
    r.post('/hello', { permission: 'signed-in' }, async (c) => {
      const locale: Locale = (await readFields(c)).locale === 'nl' ? 'nl' : 'en';
      const day = await today(c.db);
      const me = c.person.id;
      const [created] = await c.db.orm
        .insert(windows)
        .values({ personId: me, firstSeen: Date.now(), lastDay: day, thing: pick(THINGS, me), light: pick(LIGHTS, me), locale })
        .onConflictDoNothing()
        .returning({ id: windows.personId });
      if (created) {
        c.publish(CHANGES, { id: me });
        for (const [lang, people] of await audience(c.db, ne(windows.personId, me))) {
          void c.notify({ title: TEXTS[lang].joined(c.person.name), body: TEXTS[lang].joinedBody, tag: `house.joined.${me}`, to: { people } });
        }
      } else {
        const [back] = await c.db.orm
          .update(windows)
          .set({ lastDay: day, locale })
          .where(and(eq(windows.personId, me), or(ne(windows.lastDay, day), ne(windows.locale, locale))))
          .returning({ id: windows.personId });
        if (back) c.publish(CHANGES, { id: me });
      }
      return c.json(await readHouse(c, day));
    });

    r.put('/window', { permission: 'signed-in' }, async (c) => {
      const { thing, light } = await readFields(c);
      if (!THINGS.includes(thing as Thing) || !LIGHTS.includes(light as Light)) {
        return c.error(400, 'invalid_body', 'unknown thing or light');
      }
      const set = { thing: thing as Thing, light: light as Light };
      const me = c.person.id;
      // Only an update: a window is lit by `/hello`, which also tells the others that someone joined.
      const [changed] = await c.db.orm
        .update(windows)
        .set(set)
        .where(and(eq(windows.personId, me), or(ne(windows.thing, set.thing), ne(windows.light, set.light))))
        .returning({ id: windows.personId });
      if (changed) c.publish(CHANGES, { id: me });
      else if ((await c.db.orm.select({ id: windows.personId }).from(windows).where(eq(windows.personId, me))).length === 0) {
        return c.error(409, 'no_window', 'Open the app first, then decorate your window');
      }
      return c.json(await readHouse(c, await today(c.db)));
    });

    r.put('/answer', { permission: 'signed-in' }, async (c) => {
      const input = await readFields(c);
      const body = cleanText(input.text, MAX_ANSWER);
      if (body === null) return c.error(400, 'invalid_body', `text must have 1 to ${MAX_ANSWER} characters`);
      const day = await today(c.db);
      if (input.day !== day) return c.error(409, 'day_changed', 'A new question has started');
      await c.db.orm
        .insert(answers)
        .values({ personId: c.person.id, day, body })
        .onConflictDoUpdate({ target: answers.personId, set: { day, body } });
      c.publish(CHANGES, { id: c.person.id });
      return c.json(await readHouse(c, day));
    });

    r.put('/question', { permission: 'signed-in' }, async (c) => {
      // Right after setup the owner has the admin permission but no role yet, so either will do.
      if (!c.person.permissions.includes('house.ask') && !c.person.permissions.includes('admin')) return c.error(403, 'forbidden');
      const body = cleanText((await readFields(c)).text, MAX_QUESTION);
      if (body === null) return c.error(400, 'invalid_body', `text must have 1 to ${MAX_QUESTION} characters`);
      const zone = await instanceZone(c.db);
      const now = Date.now();
      const day = dayAt(now, zone);
      await c.db.batch([
        c.db.orm.insert(questions).values({ day, body }).onConflictDoUpdate({ target: questions.day, set: { body } }),
        c.db.orm.delete(questions).where(ne(questions.day, day)),
        c.db.orm.delete(answers),
      ]);
      c.publish(CHANGES, {});
      // Once a day at most, so asking again (to fix a typo, say) doesn't alert everyone again.
      const [first] = await c.db.orm
        .insert(meta)
        .values({ key: 'asked', value: day })
        .onConflictDoUpdate({ target: meta.key, set: { value: day }, setWhere: ne(meta.value, day) })
        .returning({ key: meta.key });
      if (first) c.waitUntil(announceQuestion(c, day, questionTtl(now, zone), c.person.id));
      const asked: AskedState = { ...(await readHouse(c, day)), announced: first !== undefined };
      return c.json(asked);
    });
  },
});

