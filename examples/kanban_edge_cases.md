# Kanban Board

<!-- Config: Last Task ID: 12 -->
<!-- Format: v2 -->

## ⚙️ Configuration

**Columns**: 📝 To Do (todo) | 🚀 In Progress (in-progress) | 👀 In Review (in-review) | ✅ Done (done)

**Categories**: garden, workshop, kitchen, general

**Users**: @alex, @sam

**Priorities**: 🔴 Critical | 🟠 High | 🟡 Medium | 🟢 Low

**Tags**: #feature #bug #docs #maintenance #research

---

## Tasks

### TASK-001 | Build a raised bed

**Status**: done
**Priority**: 🟠 High | **Category**: garden | **Assigned**: @alex
**Created**: 2026-03-01 | **Started**: 2026-03-02 | **Finished**: 2026-03-09
**Tags**: #feature

Build a raised bed for the vegetable patch.

Keep it low enough to reach from both sides, and leave room for a path between the beds.

Material notes:
  - untreated larch boards
  - corner posts from the leftover timber

**Subtasks**:
- [x] Measure the spot
- [x] Cut the boards
- [x] Assemble and level

**Result**:
Finished in one weekend. The bed is 1.2 m wide.

**Modified files**:
- plans/raised-bed.md
- shopping-list.md

### TASK-002 | Fix the squeaky door

**Status**: todo
**Priority**: Critical
**Created**: 2026-03-10

### TASK-003 | Sort the tool wall

**Status**: todo
**Priority**: 🟡 Medium | **Assigned**: @sam
**Created**: 2026-03-11
**Tags**: #maintenance

Group the tools by use and label the shelves.

### TASK-004 | Compare two paint brands

**Status**: in-progress
**Priority**: 🟢 Low | **Category**: workshop
**Created**: 2026-03-12 | **Started**: 2026-03-13 | **Due**: 2026-04-01
**Tags**: #research

**Parent**: TASK-001 (shared decisions)
**Related**: TASK-003

Compare coverage, drying time and price for the two brands in the shop.

**Subtasks**:
- [x] Collect the prices
- [ ] Test both on a scrap board
- [ ] Decide

**Decisions**:
- Use the cheaper brand for the shed
- Use the better brand for the door

**Technical decisions**:
- Two coats each, sanded in between

**Tests performed**:
- Scrap board A: dry after 3 hours
- Scrap board B: dry after 5 hours

### TASK-005 | Plan the herb corner

**Status**: in-review
**Priority**: 🟠 High | **Category**: kitchen | **Assigned**: @alex, @sam
**Created**: 2026-03-14

Pick the herbs and a sunny spot near the kitchen door.

**Subtasks**:
- [x] List the herbs
- [ ] Choose the pots

**Links**:
- https://example.com/herbs

**Review**:
Waiting for a second opinion on the pots.

**Notes**:
Basil needs the warmest spot.

**Questions**:
- Is the south wall free by May?

### TASK-006 | Description only, notes with sub-sections

**Status**: todo
**Priority**: 🔴 Critical | **Category**: general
**Created**: 2026-03-15

First line of the description.

**Notes**:

**Result**:
Nothing yet.

**Open points**:
- one
- two


### TASK-007 | Blank line before the status and no dates

**Status**: todo

Just a description, no priority, no tags.
