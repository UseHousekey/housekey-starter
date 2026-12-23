// EXAMPLE app: Full house. Every person has a window in one 3D house, and everyone answers one
// question a day. One app for everyone: it adapts to the person from me(), see
// https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#one-app-for-everyone
// All names, questions and answers are rendered as text, never as HTML.
import '@fontsource-variable/plus-jakarta-sans';
import { api, can, HousekeyError, install, live, me, onAppChange, onMeChange, pairing, push, signOut, type Me } from '@housekey/client';
import { list, locale, setLocale, t, type Key } from './i18n';
import { CHANGES, LIGHTS, phaseAt, THINGS, type AskedState, type HouseState, type Light, type Neighbour, type Phase, type Thing } from './model';
import { questionFor } from './questions';
import type { HouseScene } from './scene';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const [top, windows, panel, toast, sheet] = [$('top'), $('windows'), $('panel'), $('toast'), $<HTMLDialogElement>('sheet')];

let who: Me;
let house: HouseState;
let scene: HouseScene | null = null;
let focused: string | null = null;
let editing = false;
/** What someone is typing, kept here because the panel is redrawn when others answer. */
let draft = '';
let notice: Key | null = null;
let clockPhase: Phase = phaseAt(new Date().getHours());
let phase = clockPhase;

const readOnly = () => who.viewAs !== null;
const simple = () => who.settings.simpleMode === true;
const isOwner = () => can('admin') && !readOnly();
const label = (p: Neighbour) => (p.id === who.person.id ? t('you') : p.name);

type Child = Node | string | false | null | undefined;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c): c is Node | string => Boolean(c)));
  return node;
}

function button(text: string, onClick: () => unknown, className = 'primary'): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function link(text: string, href: string, className = 'primary') {
  const a = el('a', className, text);
  a.href = href;
  return a;
}

function errorKey(err: unknown): Key {
  return err instanceof HousekeyError && err.code === 'network' ? 'error.network' : 'error.other';
}

function showToast(text: string) {
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(Number(toast.dataset.timer));
  toast.dataset.timer = String(setTimeout(() => toast.classList.remove('show'), 4200));
}

/** Sends a change and shows the house the server answers with; null when it failed. */
async function change<T extends HouseState = HouseState>(path: string, json: unknown): Promise<T | null> {
  try {
    const next = await api<T>('house', path, { method: 'PUT', json });
    notice = null;
    update(next);
    return next;
  } catch (err) {
    if (err instanceof HousekeyError && err.code === 'day_changed') {
      notice = 'newDay';
      await refresh();
    } else {
      notice = errorKey(err);
      render();
    }
    return null;
  }
}

function questionText() {
  return house.question ?? questionFor(house.day, locale);
}

function answerForm(): HTMLElement {
  const field = el('textarea');
  field.id = 'answer';
  field.rows = 2;
  field.maxLength = 200;
  field.required = true;
  field.value = draft;
  field.addEventListener('input', () => (draft = field.value));
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  const caption = el('label', 'hidden', t('answerLabel'));
  caption.htmlFor = field.id;
  const send = el('button', 'primary', editing ? t('save') : t('send'));
  const form = el(
    'form',
    'answer',
    caption,
    field,
    el('div', 'row', send, editing && button(t('cancel'), () => ((editing = false), render()), 'quiet')),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!field.value.trim()) return;
    send.disabled = true;
    editing = !(await change('/answer', { text: field.value, day: house.day })) && editing;
    if (!notice) draft = '';
    render();
  });
  return form;
}

function answerList(): HTMLElement {
  const byId = new Map(house.people.map((p) => [p.id, p]));
  const answers = [...house.answers!].sort((a, b) => Number(b.id === who.person.id) - Number(a.id === who.person.id));
  return el(
    'ul',
    'answers',
    ...answers.map(({ id, text }) => {
      const person = byId.get(id)!;
      const item = el('li', '', el('strong', '', label(person)), el('span', '', text));
      item.style.setProperty('--light', LIGHTS[person.light]);
      return item;
    }),
  );
}

function darkNames(): string[] {
  return house.people.filter((p) => !p.lit && p.id !== who.person.id).map((p) => p.name);
}

function todayPanel(): Child[] {
  const waiting = house.people.filter((p) => p.answered && p.id !== who.person.id).length;
  const answering = !readOnly() && (house.myAnswer === null || editing);
  const dark = darkNames();
  return [
    el('p', 'eyebrow', t('today')),
    el('h2', '', questionText()),
    notice && el('p', 'notice', t(notice)),
    answering && answerForm(),
    house.answers
      ? !editing && answerList()
      : el('p', 'muted', t(waiting === 0 ? 'hidden.none' : waiting === 1 ? 'hidden.one' : 'hidden.many', { n: waiting })),
    house.answers?.length === 1 && house.people.length > 1 && !editing && el('p', 'muted', t('onlyYou')),
    house.myAnswer !== null && !editing && !readOnly() && !simple() &&
      button(t('change'), () => ((editing = true), (draft = house.myAnswer ?? ''), render(), $('answer').focus()), 'quiet'),
    isOwner() && (house.people.length === 1 || dark.length > 0) &&
      el(
        'div',
        'invite',
        el('p', '', house.people.length === 1 ? t('alone') : t('next', { names: list(dark.length > 3 ? [...dark.slice(0, 3), t('more', { n: dark.length - 3 })] : dark) })),
        link(t('invite'), '/admin/'),
      ),
  ];
}

function choices<T extends string>(legend: string, options: readonly T[], chosen: T, name: (o: T) => string, onPick: (o: T) => void, paint?: (b: HTMLElement, o: T) => void) {
  const group = el('div', paint ? 'choices colours' : 'choices');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', legend);
  for (const option of options) {
    const b = button(paint ? '' : name(option), () => onPick(option), 'choice');
    b.setAttribute('aria-pressed', String(option === chosen));
    if (paint) {
      b.setAttribute('aria-label', name(option));
      b.title = name(option);
      paint(b, option);
    }
    group.append(b);
  }
  return [el('p', 'eyebrow', legend), group];
}

function windowPanel(p: Neighbour): Child[] {
  const back = button(t('back'), () => focus(null), 'quiet back');
  if (p.id === who.person.id) {
    const save = (thing: Thing, light: Light) => void change('/window', { thing, light });
    return [
      el('h2', '', t('yours')),
      ...(readOnly()
        ? []
        : [
            ...choices(t('thing'), THINGS, p.thing, (o) => t(`thing.${o}`), (o) => save(o, p.light)),
            ...choices(t('light'), Object.keys(LIGHTS) as Light[], p.light, (o) => t(`light.${o}`), (o) => save(p.thing, o), (b, o) =>
              b.style.setProperty('--light', LIGHTS[o]),
            ),
          ]),
      notice && el('p', 'notice', t(notice)),
      back,
    ];
  }
  const answer = house.answers?.find((a) => a.id === p.id);
  const said = answer && el('blockquote', '', answer.text);
  if (said) said.style.setProperty('--light', LIGHTS[p.light]);
  return [
    el('h2', '', p.name),
    !p.lit && el('p', '', t('dark', { name: p.name })),
    !p.lit && isOwner() && link(t('makeInvite'), `/admin/people/${encodeURIComponent(p.id)}`),
    p.lit && el('p', 'muted', t(p.today ? 'hereToday' : 'notToday')),
    said && el('p', 'eyebrow', questionText()),
    said,
    p.answered && !house.answers && el('p', '', t('answeredHidden')),
    back,
  ];
}

function render() {
  const lit = house.people.filter((p) => p.lit).length;
  const all = house.people.length;
  const status = lit < all ? t('lights', { lit, all }) : t(all === 1 ? 'oneLight' : 'full');
  const menu = button('', openMenu, 'menu');
  menu.setAttribute('aria-label', t('menu'));
  top.replaceChildren(el('div', '', el('h1', '', t(`hello.${phase}`, { name: who.person.name })), el('p', '', status)), ...(simple() ? [] : [menu]));

  const typing = document.activeElement?.id === 'answer' ? ($<HTMLTextAreaElement>('answer').selectionStart ?? 0) : null;
  const person = house.people.find((p) => p.id === focused);
  const content = person ? windowPanel(person) : todayPanel();
  panel.replaceChildren(
    ...[
      ...content,
      simple() && !person && !readOnly() && button(t('decorate'), () => focus(who.person.id), 'quiet'),
      ...(simple() && !person ? pairingHint() : []),
    ].filter((c): c is Node => Boolean(c)),
  );
  if (typing !== null) {
    const field = document.getElementById('answer') as HTMLTextAreaElement | null;
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(typing, typing);
  }

  windows.setAttribute('aria-label', t('windows'));
  const active = (document.activeElement as HTMLElement | null)?.dataset.person;
  windows.replaceChildren(
    ...house.people.map((p) => {
      const b = button(label(p), () => focus(p.id), p.lit ? 'lit' : '');
      b.dataset.person = p.id;
      b.setAttribute('aria-label', t(p.lit ? 'window.lit' : 'window.dark', { name: label(p) }));
      b.style.setProperty('--light', LIGHTS[p.light]);
      return b;
    }),
  );
  if (active) windows.querySelector<HTMLElement>(`[data-person="${CSS.escape(active)}"]`)?.focus();
  measure();
}

/** Tells the 3D view which part of the screen the header and panel leave free. */
function measure() {
  if (!scene) return;
  const box = panel.getBoundingClientRect();
  const wide = box.left > 0;
  scene.setInsets({ top: top.getBoundingClientRect().bottom, right: wide ? innerWidth - box.left : 0, bottom: wide ? 0 : innerHeight - box.top, left: 0 });
}

function focus(id: string | null) {
  if (id === focused) return;
  focused = id;
  editing = false;
  notice = null;
  scene?.focus(id);
  document.body.classList.toggle('focused', id !== null);
  panel.scrollTop = 0;
  render();
}

function update(next: HouseState) {
  const before = new Map(house?.people.map((p) => [p.id, p.lit]));
  if (house && next.day !== house.day) {
    editing = false;
    draft = '';
  }
  const changed = JSON.stringify(next) !== JSON.stringify(house);
  house = next;
  if (!changed) return;
  if (focused && !next.people.some((p) => p.id === focused)) focus(null);
  render();
  scene?.setPeople(next.people, label);
  const arrived = before.size > 0 ? next.people.find((p) => p.lit && !before.get(p.id) && p.id !== who.person.id) : undefined;
  if (arrived) {
    showToast(t('joined', { name: arrived.name }));
    scene?.visit(arrived.id);
  }
}

function promptCard(key: 'look' | 'questions' | 'things' | 'page' | 'new') {
  const text = t(`prompt.${key}`);
  const body = el('p', '', text);
  const copy = button(
    t('copy'),
    async () => {
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = t('copied');
      } catch {
        getSelection()?.selectAllChildren(body);
        copy.textContent = t('copyFailed');
      }
    },
    'primary',
  );
  const card = el('details', '', el('summary', '', t(`prompt.${key}.title`)), body, copy);
  card.name = 'prompt';
  card.addEventListener('toggle', () => {
    if (card.open) card.scrollIntoView({ block: 'nearest' });
    else copy.textContent = t('copy');
  });
  return card;
}

function askForm() {
  const field = el('input');
  field.id = 'ask';
  field.maxLength = 140;
  field.required = true;
  const caption = el('label', '', t('ask'));
  caption.htmlFor = field.id;
  const form = el('form', 'ask', caption, field, el('p', 'muted', t('askHint')), el('button', 'primary', t('askButton')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const asked = field.value.trim() ? await change<AskedState>('/question', { text: field.value }) : null;
    if (asked) {
      editing = false;
      sheet.close();
      focus(null);
      showToast(t(asked.announced ? 'askAnnounced' : 'askChanged'));
    }
  });
  return form;
}

/** On an iPhone an app on the home screen that starts signed out (added before joining, or on an older iOS) needs a pairing code. */
function pairingHint(): Child[] {
  if (readOnly() || can('admin') || install.platform() !== 'ios-safari') return [];
  return [el('p', '', t('pairHint')), button(t('pair'), () => (sheet.close(), pairing.show().catch(showError)), 'quiet')];
}

const installable = () => ['prompt', 'instructions'].includes(install.can());

/** Must run straight from a tap: the browser's own dialog refuses to open otherwise. */
function addToHomeScreen() {
  if (install.can() === 'prompt') install.prompt().catch(showError);
  else void install.showSteps();
}

/** Remembers per browser that the invitation was shown, so it never comes back. */
const INVITED = 'fullhouse.installInvite';
/** A browser that offers installing a little late may still bring up the invitation this long after start, not later. */
const INVITE_WINDOW_MS = 5000;

function invited(): boolean {
  try {
    return localStorage.getItem(INVITED) !== null;
  } catch {
    // Without storage it can't be remembered, so it isn't shown at all rather than on every start.
    return true;
  }
}

const desktop = () => install.platform() === 'desktop';

/** Once per browser, full screen: the app is meant to live on a phone's home screen, so not on computers. */
function inviteToInstall() {
  if (readOnly() || desktop() || !installable() || invited() || sheet.open || document.activeElement?.id === 'answer') return;
  try {
    localStorage.setItem(INVITED, new Date().toISOString());
  } catch {
    return;
  }
  const heading = el('h2', '', t('install.heading'));
  heading.id = 'invitation-heading';
  const invitation = el('dialog', 'invitation');
  // The icon people will look for on their home screen; the heading already names the app.
  const icon = el('img', 'icon');
  icon.src = 'icon-512.png';
  icon.alt = '';
  invitation.append(
    icon,
    heading,
    el('p', '', t('install.why')),
    button(t('install.button'), () => (invitation.close(), addToHomeScreen())),
    button(t('install.browser'), () => invitation.close(), 'link'),
  );
  invitation.setAttribute('aria-labelledby', heading.id);
  const stop = install.onChange(() => installable() || invitation.close());
  invitation.addEventListener('close', () => (stop(), invitation.remove()));
  document.body.append(invitation);
  invitation.showModal();
}

function installSection(): HTMLElement {
  const section = el(
    'section',
    'install',
    el('p', '', t(desktop() ? 'install.desktopHint' : 'install.hint')),
    button(t(desktop() ? 'install.desktop' : 'install.button'), () => (sheet.close(), addToHomeScreen())),
  );
  const show = () => (section.hidden = !installable());
  show();
  sheet.addEventListener('close', install.onChange(show), { once: true });
  return section;
}

/**
 * The switch for notifications on this device: off until the person turns it on, and only in the
 * menu, so it never asks by itself. On iPhone they work only in the app on the home screen.
 */
function notificationsSection(): HTMLElement {
  const section = el('section', 'notifications', el('h3', '', t('push.title')));
  section.hidden = true;
  const box = el('input');
  box.type = 'checkbox';
  box.id = 'push';
  box.setAttribute('role', 'switch');
  const caption = el('label', 'switch', box, t('push.label'));
  caption.htmlFor = box.id;
  const note = el('p', 'muted');
  const show = (state: Awaited<ReturnType<typeof push.state>>, error?: unknown) => {
    section.hidden = state === 'unsupported';
    box.checked = state === 'on';
    box.disabled = false;
    const switchable = state === 'on' || state === 'off';
    note.textContent = error ? t(errorKey(error)) : state === 'install-first' ? t('push.installFirst') : state === 'blocked' ? t('push.blocked') : t('push.hint');
    section.replaceChildren(section.firstChild!, ...(switchable ? [caption] : []), note);
  };
  box.addEventListener('change', async () => {
    box.disabled = true;
    try {
      show(box.checked ? await push.enable() : await push.disable());
    } catch (err) {
      show(await push.state(), err);
    }
  });
  void push.state().then((state) => show(state), () => show('unsupported'));
  return section;
}

function openMenu() {
  const people = el(
    'ul',
    'people',
    ...house.people.map((p) => {
      const b = button(label(p), () => (sheet.close(), focus(p.id)), p.lit ? 'lit' : '');
      b.style.setProperty('--light', LIGHTS[p.light]);
      return el('li', '', b);
    }),
  );
  const canAsk = (can('admin') || can('house.ask')) && !readOnly();
  const close = button('', () => sheet.close(), 'close');
  close.setAttribute('aria-label', t('close'));
  const content: Child[] = [
    el('h3', '', t('everyone')),
    people,
    isOwner() && link(t('admin'), '/admin/', 'quiet'),
    canAsk && askForm(),
    !readOnly() && installSection(),
    !readOnly() && notificationsSection(),
    isOwner() && el('section', 'prompts', el('h3', '', t('makeYours')), el('p', '', t('makeYoursIntro')), el('div', 'cards', promptCard('look'), promptCard('questions'), promptCard('things'), promptCard('page'), promptCard('new'))),
    ...pairingHint(),
    !readOnly() && button(t('signOut'), () => signOut().catch(showError), 'quiet'),
  ];
  sheet.replaceChildren(el('header', '', el('h2', '', t('menu')), close), el('div', 'scroll', ...content));
  sheet.setAttribute('aria-label', t('menu'));
  sheet.showModal();
}

function showError(err: unknown) {
  sheet.close();
  showToast(t(errorKey(err)));
}

/** Lights your window, or marks you as here today; never while the admin views the app as you. */
async function hello(): Promise<HouseState> {
  const next = await api<HouseState>('house', '/hello', { json: { locale } });
  greeted = next.day;
  return next;
}

let greeted: string | null = null;
let loading: Promise<void> | null = null;
let queued = false;

async function load() {
  const next = await api<HouseState>('house');
  update(next);
  // A new day while the app stays open: once you look at it, you were here today.
  if (!readOnly() && !document.hidden && greeted !== next.day) update(await hello());
}

/** One load at a time, and one more after it for every change that came in meanwhile. */
function refresh(): Promise<void> {
  if (loading) {
    queued = true;
    return loading;
  }
  loading = (async () => {
    do {
      queued = false;
      await load();
    } while (queued);
  })().finally(() => (loading = null));
  return loading;
}

/** Without live updates (an older proxy, a platform without them), the house is loaded now and then while it is on screen. */
const SLOW_REFRESH = 60_000;

/**
 * Live updates tell the app when someone joins, comes by, decorates or answers, and when a new day
 * starts; it then loads the house again. Each person's GET decides which answers they may read. A
 * role or setting the admin changes reaches the open app the same way, through onMeChange.
 */
function keepUpToDate() {
  let status = 'connecting';
  let timer = 0;
  const quietly = () => refresh().catch(() => {
    // Keeps showing the last known house; the next change or round tries again.
  });
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  // A running timer is kept: a socket that keeps connecting and dropping changes the status every few
  // seconds, and restarting the timer each time would postpone the refresh for good.
  const schedule = () => {
    if (status === 'live' || document.hidden) stop();
    else if (!timer) {
      timer = window.setTimeout(() => {
        timer = 0;
        void quietly().then(schedule);
      }, SLOW_REFRESH);
    }
  };
  live.subscribe(CHANGES, {
    reset: () => void quietly(),
    message: () => void quietly(),
    status: (next) => {
      status = next;
      schedule();
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return stop();
    tickPhase();
    // While live, the toolkit reconnects and the reset loads the house; otherwise load it now.
    if (status !== 'live') {
      stop();
      void quietly().then(schedule);
    }
    else if (!readOnly() && greeted !== house.day) void quietly();
  });
  setInterval(tickPhase, 60_000);
  // A role or setting the admin changes while the app is open (asking a question, simple mode, the
  // name) shows at once; the menu, if open, is laid out again.
  onMeChange((next) => {
    who = next;
    setLocale(who.locale);
    document.title = t('title');
    document.body.classList.toggle('simple', simple());
    render();
    if (sheet.open) {
      sheet.close();
      openMenu();
    }
  });
}

function tickPhase() {
  const now = phaseAt(new Date().getHours());
  if (now !== clockPhase) setPhase((clockPhase = now));
}

function setPhase(next: Phase) {
  if (next === phase && document.documentElement.dataset.phase === next) return;
  phase = next;
  document.documentElement.dataset.phase = next;
  scene?.setPhase(next);
  if (house) render();
}

async function loadScene() {
  // Without 3D the same windows are shown as a plain list.
  const fallback = setTimeout(() => document.body.classList.add('flat'), 4000);
  try {
    const [module] = await Promise.all([import('./scene'), document.fonts.load('700 48px "Plus Jakarta Sans Variable"')]);
    const canvas = $<HTMLCanvasElement>('scene');
    scene = new module.HouseScene(canvas);
    // Phones drop the 3D context after long backgrounding or under memory pressure: show the list
    // meanwhile, and the house again once the browser gives the context back. Not by reloading: the
    // context often comes back the moment the phone wakes, before its connection does, and a fresh
    // page then has nothing to show.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      document.body.classList.add('flat');
    });
    canvas.addEventListener('webglcontextrestored', () => document.body.classList.remove('flat'));
    scene.onPick = focus;
    scene.setPhase(phase);
    measure();
    scene.setPeople(house.people, label);
    scene.focus(focused);
    document.body.classList.remove('flat');
    document.body.classList.add('ready');
  } catch {
    document.body.classList.add('flat');
  }
  clearTimeout(fallback);
}

/**
 * A page whose first requests get no answer says so after this long: until then it shows only the
 * sky. A late answer still opens the house.
 */
const START_PATIENCE_MS = 8000;

async function start() {
  setPhase(phase);
  onAppChange();
  // The instance's language until me() tells this person's, so an early message isn't in English for everyone.
  setLocale(document.querySelector('meta[name="hk-runtime"]')?.getAttribute('data-locale') ?? locale);
  const unreachable = () => panel.replaceChildren(el('p', '', t('unreachable')), button(t('retry'), () => location.reload()));
  const waiting = setTimeout(unreachable, START_PATIENCE_MS);
  try {
    who = await me();
    setLocale(who.locale);
    house = undefined!;
    update(who.viewAs ? await api<HouseState>('house') : await hello());
  } catch {
    unreachable();
    return;
  } finally {
    clearTimeout(waiting);
  }
  document.title = t('title');
  document.body.classList.toggle('simple', simple());
  new ResizeObserver(measure).observe(panel);
  addEventListener('resize', measure);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.open) focus(null);
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.close();
  });
  keepUpToDate();
  document.body.dataset.ready = 'true';
  inviteToInstall();
  setTimeout(install.onChange(inviteToInstall), INVITE_WINDOW_MS);
  await loadScene();
}

void start();
