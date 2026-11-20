# Kanban Board

<!-- Config: Last Task ID: 5 -->
<!-- Format: v2 -->

## ⚙️ Configuration

**Columns**: 📝 To Do (todo) | 🚀 In Progress (in-progress) | 👀 In Review (in-review) | ✅ Done (done)

**Categories**: docs, general

**Users**: @alex

**Priorities**: 🔴 Critical | 🟠 High | 🟡 Medium | 🟢 Low

**Tags**: #feature #bug

---

## Tasks

### TASK-001 | Emoji priority with all three fields

**Status**: todo
**Priority**: 🟠 High | **Category**: docs | **Assigned**: @alex
**Created**: 2026-11-01
**Tags**: #feature

First paragraph.

Second paragraph after a blank line.

  - indented list item
  - another one

**Subtasks**:
- [x] done one
- [ ] open one

**Result**:
Worked.

**Modified files**:
- `src/a.js`
- `src/b.js`

### TASK-002 | Priority without category

**Status**: todo
**Priority**: Critical
**Created**: 2026-11-02

### TASK-003 | Plain task with notes

**Status**: in-progress
**Priority**: Medium | **Category**: general
**Created**: 2026-11-03 | **Started**: 2026-11-04
**Tags**: #bug

Short description.

**Notes**:
Some notes.

**Decisions**:
- kept inside the notes

### TASK-004 | Review section and Dependencies

**Status**: in-review
**Priority**: 🟢 Low | **Assigned**: @alex
**Created**: 2026-11-05

**Parent**: TASK-001 (shared decisions)

Description with a parent line above.

**Subtasks**:
- [ ] one

**Dependencies**:
- TASK-001

**Tests performed**:
- all green


### TASK-005 | Done, double blank line before

**Status**: done
**Priority**: 🔴 Critical | **Category**: docs
**Created**: 2026-11-06 | **Finished**: 2026-11-07
