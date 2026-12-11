import test from 'node:test';
import assert from 'node:assert/strict';
import { mountNotificationDialog } from '../lib/notification-ui.js';

function harness(hash = '') {
  const classes = new Set(), nodes = new Map(), replaced = [];
  const doc = {body: {}, documentElement: {classList: {add: c => classes.add(c), remove: c => classes.delete(c)}}, getElementById: id => nodes.get(id)};
  function node() {
    const handlers = new Map();
    return {open: false, isConnected: true, attributes: {},
      addEventListener(name, handler) {handlers.set(name, handler);},
      emit(name, props = {}) {handlers.get(name)?.({target: this, ...props});},
      setAttribute(name, value) {this.attributes[name] = value;},
      focus() {doc.activeElement = this;},
      showModal() {this.open = true;},
      close() {this.open = false; this.emit('close');},
      getBoundingClientRect() {return {left: 20, right: 300, top: 20, bottom: 500};},
    };
  }
  for (const id of ['notificationCard', 'notificationToggle', 'notificationClose']) nodes.set(id, node());
  const win = Object.assign(node(), {location: {hash, pathname: '/', search: '?region=kr'}, history: {state: {keep: true}, replaceState(state, _, url) {replaced.push({state, url});win.location.hash = '';}}});
  const dialog = nodes.get('notificationCard'), toggle = nodes.get('notificationToggle'), close = nodes.get('notificationClose');
  doc.activeElement = doc.body;
  mountNotificationDialog(doc, win);
  return {doc, win, dialog, toggle, close, classes, replaced, node};
}

test('keyboard focus wraps between visible enabled controls and skips collapsed details', () => {
  const h = harness(), last = h.node(), hidden = h.node(), disabled = h.node();
  for (const n of [h.close, last, hidden, disabled]) Object.assign(n, {tabIndex: 0, getClientRects: () => [1]});
  hidden.getClientRects = () => [];disabled.disabled = true;
  h.dialog.querySelectorAll = () => [h.close, last, hidden, disabled];
  h.dialog.contains = n => [h.close, last, hidden, disabled].includes(n);
  h.toggle.emit('click');let prevented = 0;
  h.dialog.emit('keydown', {key: 'Tab', shiftKey: true, preventDefault() {prevented++;}});
  assert.equal(h.doc.activeElement, last);
  h.dialog.emit('keydown', {key: 'Tab', shiftKey: false, preventDefault() {prevented++;}});
  assert.equal(h.doc.activeElement, h.close);assert.equal(prevented, 2);
});

test('notification view starts closed; opening and closing restores focus and scroll without subscription APIs', () => {
  const h = harness();
  assert.equal(h.dialog.open, false);
  h.toggle.focus();h.toggle.emit('click');
  assert.equal(h.dialog.open, true);assert.equal(h.doc.activeElement, h.close);
  assert.equal(h.toggle.attributes['aria-expanded'], 'true');assert.ok(h.classes.has('notificationDialogOpen'));
  h.toggle.emit('click');h.close.emit('click');
  assert.equal(h.dialog.open, false);assert.equal(h.doc.activeElement, h.toggle);
  assert.equal(h.toggle.attributes['aria-expanded'], 'false');assert.equal(h.classes.size, 0);assert.equal(h.replaced.length, 0);
});

test('the visible X closes on pointerup when touch browsers suppress click after a map gesture', () => {
  const h = harness();h.toggle.emit('click');let prevented = 0, stopped = 0;
  h.close.emit('pointerup', {preventDefault() {prevented++;}, stopPropagation() {stopped++;}});
  assert.equal(h.dialog.open, false);
  assert.equal(h.doc.activeElement, h.toggle);
  assert.equal(prevented, 1);assert.equal(stopped, 1);
});

test('test-notification deep links open the dialog and close preserves the query and history state', () => {
  const h = harness('#notificationCard');assert.equal(h.dialog.open, true);
  h.dialog.close(); // Native Escape uses this same close event.
  assert.deepEqual(h.replaced, [{state: {keep: true}, url: '/?region=kr'}]);
  assert.equal(h.doc.activeElement, h.toggle);
  h.win.location.hash = '#notificationCard';h.win.emit('hashchange');assert.equal(h.dialog.open, true);
  h.win.location.hash = '#map';h.close.emit('click');assert.equal(h.win.location.hash, '#map');assert.equal(h.replaced.length, 1);
});

test('only a gesture beginning and ending on the backdrop closes the dialog', () => {
  const h = harness();h.toggle.emit('click');
  h.dialog.emit('pointerdown', {clientX: 100, clientY: 100});h.dialog.emit('click', {clientX: 0, clientY: 0});
  assert.equal(h.dialog.open, true);
  h.dialog.emit('pointerdown', {clientX: 0, clientY: 0});h.dialog.emit('click', {clientX: 100, clientY: 100});
  assert.equal(h.dialog.open, true);
  h.dialog.emit('pointerdown', {clientX: 0, clientY: 0});h.dialog.emit('click', {clientX: 0, clientY: 0});
  assert.equal(h.dialog.open, false);
});
