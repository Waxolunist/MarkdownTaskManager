import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Load the real scripts into a sandbox that supplies the few globals they read.
function load(content) {
    const notes = [];
    const ctx = vm.createContext({
        console: { log() {}, warn() {}, error() {} },
        document: { addEventListener() {} },
        t: (key) => key,
        showNotification: (msg, type) => notes.push([msg, type]),
        clean: (s) => s.replace(/[^\w\s]+/, '').trim(),
    });
    for (const f of ['01-state', '04-io', '04a-task-blocks', '08-board', '11-generate']) {
        vm.runInContext(readFileSync(new URL(`../src/scripts/${f}.js`, import.meta.url), 'utf8'), ctx);
    }
    vm.runInContext('parseMarkdown(__content)', Object.assign(ctx, { __content: content }));
    return Object.assign(ctx, { notes });
}
// An artificial board with the awkward shapes (examples/kanban_edge_cases.md)
const exampleText = readFileSync(new URL('../examples/kanban_edge_cases.md', import.meta.url), 'utf8');
const fixture = readFileSync(new URL('./fixtures/roundtrip.md', import.meta.url), 'utf8');
const task = (ctx, id) => vm.runInContext(`tasks.find(t => t.id === '${id}')`, ctx);
const save = (ctx) => vm.runInContext('serializeBoard()', ctx);
const lines = (s) => s.split('\n').filter((l) => l.trim());

// Lines that differ between two texts, as { removed, added }
function diff(a, b) {
    const count = (ls) => ls.reduce((m, l) => m.set(l, (m.get(l) || 0) + 1), new Map());
    const A = count(lines(a)), B = count(lines(b));
    const out = { removed: [], added: [] };
    for (const [l, n] of A) for (let i = 0; i < n - (B.get(l) || 0); i++) out.removed.push(l);
    for (const [l, n] of B) for (let i = 0; i < n - (A.get(l) || 0); i++) out.added.push(l);
    return out;
}

test('parses priority, category and assignee one by one', () => {
    const ctx = load(fixture);
    const t1 = task(ctx, 'TASK-001');
    assert.equal(t1.priority, '🟠 High');
    assert.equal(t1.category, 'docs');
    assert.deepEqual([...t1.assignees], ['@alex']);
    assert.equal(task(ctx, 'TASK-002').priority, 'Critical');
    assert.equal(task(ctx, 'TASK-002').category, '');
    assert.equal(task(ctx, 'TASK-004').priority, '🟢 Low');
    assert.deepEqual([...task(ctx, 'TASK-004').assignees], ['@alex']);
});

test('keeps paragraphs and indentation in the description', () => {
    const d = task(load(fixture), 'TASK-001').description;
    assert.equal(d, 'First paragraph.\n\nSecond paragraph after a blank line.\n\n  - indented list item\n  - another one');
});

test('saving without any edit gives back the same bytes', () => {
    for (const text of [fixture, exampleText]) {
        const r = save(load(text));
        assert.equal(r.md, text);
        assert.deepEqual([...r.lost], []);
    }
});

test('moving a card changes only its Status line', () => {
    const ctx = load(fixture);
    vm.runInContext("moveTask('TASK-002', 'in-review')", ctx);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    assert.deepEqual(diff(fixture, r.md), {
        removed: ['**Status**: todo'],
        added: ['**Status**: in-review'],
    });
    assert.ok(r.md.includes('**Priority**: Critical\n'));
});

test('moving a card in the example board changes only its Status line', () => {
    const ctx = load(exampleText);
    vm.runInContext("moveTask('TASK-004', 'in-review')", ctx);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    assert.deepEqual(diff(exampleText, r.md), { removed: ['**Status**: in-progress'], added: ['**Status**: in-review'] });
});

test('example board: results, decisions and file lists survive editing a task', () => {
    const ctx = load(exampleText);
    vm.runInContext("tasks.find(t => t.id === 'TASK-004').subtasks[1].completed = true; tasks.find(t => t.id === 'TASK-001').title = 'Build a raised bed (v2)';", ctx);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    for (const kept of ['**Technical decisions**:\n- Two coats each', '**Tests performed**:', '**Modified files**:\n- plans/raised-bed.md', '**Result**:\nFinished in one weekend.', '**Parent**: TASK-001 (shared decisions)']) {
        assert.ok(r.md.includes(kept), kept);
    }
});

test('editing a field keeps what the model does not hold', () => {
    const ctx = load(fixture);
    vm.runInContext("const x = tasks.find(t => t.id === 'TASK-001'); x.title = 'New title'; x.completed = '2026-12-01'; x.subtasks[1].completed = true; x.subtasks.push({ completed: false, text: 'added' });", ctx);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    const d = diff(fixture, r.md);
    assert.deepEqual(d.removed.sort(), ['### TASK-001 | Emoji priority with all three fields', '**Created**: 2026-11-01', '- [ ] open one'].sort());
    assert.deepEqual(d.added.sort(), ['### TASK-001 | New title', '**Created**: 2026-11-01 | **Finished**: 2026-12-01', '- [x] open one', '- [ ] added'].sort());
});

test('editing the description and notes keeps Result, Decisions and the rest', () => {
    const ctx = load(fixture);
    vm.runInContext("tasks.find(t => t.id === 'TASK-001').description = 'Only this now.'; tasks.find(t => t.id === 'TASK-003').notes = 'New notes.';", ctx);
    const r = save(ctx);
    for (const kept of ['**Result**:\nWorked.', '**Modified files**:\n- `src/a.js`', '**Priority**: 🟠 High | **Category**: docs | **Assigned**: @alex', 'Only this now.', 'New notes.']) {
        assert.ok(r.md.includes(kept), kept);
    }
    assert.ok(!r.md.includes('First paragraph.'));
    assert.ok(!r.md.includes('kept inside the notes'));
});

test('a priority is added next to the existing fields and written as the config lists it', () => {
    const ctx = load(fixture);
    vm.runInContext("tasks.find(t => t.id === 'TASK-002').category = 'docs'; tasks.find(t => t.id === 'TASK-003').priority = '🔴 Critical';", ctx);
    const r = save(ctx);
    assert.ok(r.md.includes('**Priority**: Critical | **Category**: docs\n'));
    assert.ok(r.md.includes('**Priority**: 🔴 Critical | **Category**: general\n'));
});

test('new tasks and deleted tasks save without refusing', () => {
    const ctx = load(fixture);
    vm.runInContext("tasks.push({ id: 'TASK-006', title: 'Fresh', status: 'todo', priority: '', category: 'docs', assignees: [], tags: [], created: '2026-11-09', started: '', due: '', completed: '', description: 'd', subtasks: [], notes: '' }); tasks.splice(tasks.findIndex(t => t.id === 'TASK-004'), 1);", ctx);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    assert.ok(r.md.includes('### TASK-006 | Fresh\n**Status**: todo\n**Category**: docs\n'));
    assert.ok(!r.md.includes('TASK-004'));
});

test('refuses a save that would lose content nobody edited', () => {
    const ctx = load(fixture);
    // Simulate a bug elsewhere: a task block is replaced by a lossy rewrite
    vm.runInContext("tasks.find(t => t.id === 'TASK-001')._raw = '### TASK-001 | Emoji priority with all three fields\\n**Status**: todo\\n'; ", ctx);
    vm.runInContext("tasks.find(t => t.id === 'TASK-001')._snap = taskFields(tasks.find(t => t.id === 'TASK-001'));", ctx);
    const r = save(ctx);
    assert.ok(r.lost.length > 0);
});

test('config changes patch only their line', () => {
    const ctx = load(fixture);
    vm.runInContext("config.lastTaskId = 9; config.categories.push('new');", ctx);
    const r = save(ctx);
    assert.deepEqual(diff(fixture, r.md), {
        removed: ['<!-- Config: Last Task ID: 5 -->', '**Categories**: docs, general'],
        added: ['<!-- Config: Last Task ID: 9 -->', '**Categories**: docs, general, new'],
    });
});

test('migrating a legacy file keeps sections the model does not hold', () => {
    const legacy = `# Kanban Board

<!-- Config: Last Task ID: 1 -->

## ⚙️ Configuration

**Columns**: 📝 To Do (todo) | ✅ Done (done)

---

## 📝 To Do

### TASK-001 | Old task
**Priority**: High | **Category**: docs
**Created**: 2026-01-01

Text.

**Subtasks**:
- [ ] a

**Result**:
Kept.

## ✅ Done
`;
    const ctx = load(legacy);
    const r = save(ctx);
    assert.deepEqual([...r.lost], []);
    assert.ok(r.md.includes('<!-- Format: v2 -->'));
    assert.ok(r.md.includes('### TASK-001 | Old task\n**Status**: todo\n**Priority**: High | **Category**: docs\n'));
    assert.ok(r.md.includes('**Result**:\nKept.'));
});
