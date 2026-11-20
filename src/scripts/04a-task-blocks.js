        // ===== Task block round-trip (Format v2) =====
        // Every parsed task keeps the exact text of its block (task._raw) and the model values it
        // was parsed into (task._snap). Saving writes an untouched task back verbatim and patches
        // an edited one line by line, so content the model has no field for (Result, Modified
        // files, blank lines, indented lists, ...) survives any action on the board.

        const TASK_META_KEYS = ['Status', 'Priority', 'Category', 'Assigned', 'Created', 'Started', 'Due', 'Finished', 'Tags'];
        // Meta fields that share a line when they are written by this app (emission order)
        const TASK_META_GROUPS = [['Status'], ['Priority', 'Category', 'Assigned'], ['Created', 'Started', 'Due', 'Finished'], ['Tags']];
        const TASK_META_RE = /^\s*\*\*(Status|Priority|Category|Assigned|Created|Started|Due|Finished|Tags)\*\*\s*:/;
        const TASK_META_SPLIT_RE = /\s*\|\s*(?=\*\*(?:Status|Priority|Category|Assigned|Created|Started|Due|Finished|Tags)\*\*\s*:)/;
        // The sections the model knows (Subtasks, Notes) plus the ones that used to be "extra"
        const TASK_SECTION_RE = /^\s*\*\*(Subtasks|Notes|Links|Review|Dependencies)\*\*\s*:/i;
        // Any other "**Label**:" alone on a line starts a section once the first one has begun
        const TASK_HEADING_RE = /^\s*\*\*[^*\r\n]+\*\*\s*:\s*$/;
        const TASK_SUBTASK_RE = /^\s*- \[(x| )\] (.+)/;

        // Split a task block into ordered items: header, meta lines, free text (the description),
        // and sections (subtasks / notes / any other "**Label**:" section). Trailing blank lines
        // of the block are returned apart as `tail`; join(items.lines + tail, '\n') === raw.
        function tokenizeTaskBlock(raw) {
            const lines = raw.split('\n');
            const tail = [];
            while (lines.length > 1 && !lines[lines.length - 1].trim()) tail.unshift(lines.pop());
            const items = [{ t: 'header', lines: [lines[0]] }];
            const seen = new Set();
            let cur = null;
            let inSections = false;
            for (const line of lines.slice(1)) {
                if (cur && cur.t === 'notes') { cur.lines.push(line); continue; } // notes run to the end
                const named = line.match(TASK_SECTION_RE);
                if (!inSections) {
                    if (TASK_META_RE.test(line)) { items.push({ t: 'meta', lines: [line] }); cur = null; continue; }
                    if (!named) {
                        if (cur && cur.t === 'text') cur.lines.push(line);
                        else items.push(cur = { t: 'text', lines: [line] });
                        continue;
                    }
                } else if (!named && !TASK_HEADING_RE.test(line)) {
                    cur.lines.push(line);
                    continue;
                }
                inSections = true;
                let kind = 'other';
                if (named) {
                    const key = named[1].toLowerCase();
                    if ((key === 'subtasks' || key === 'notes') && !seen.has(key)) { kind = key; seen.add(key); }
                }
                items.push(cur = { t: kind, lines: [line] });
            }
            return { items, tail };
        }

        // "**Priority**: 🟠 High | **Category**: x" → [{ key, value, text }, ...]
        function taskMetaPairs(line) {
            return line.replace(/\r$/, '').split(TASK_META_SPLIT_RE).map(text => {
                const m = text.match(/^\s*\*\*(\w+)\*\*\s*:\s*(.*?)\s*$/);
                return m ? { key: m[1], value: m[2], text: text.trim() } : { key: null, value: '', text: text.trim() };
            });
        }

        // Model values of a block, from its items. Priority, Category and Assigned are read one by
        // one, so a missing field or an emoji in the priority never hides the others.
        function readTaskItems(items) {
            const meta = {};
            items.filter(i => i.t === 'meta').forEach(i => taskMetaPairs(i.lines[0]).forEach(p => {
                if (p.key && !(p.key in meta)) meta[p.key] = p.value;
            }));
            const noCR = l => l.replace(/\r$/, '');
            const fields = {
                priority: meta.Priority || '',
                category: meta.Category || '',
                assignees: meta.Assigned ? meta.Assigned.split(',').map(a => a.trim()).filter(Boolean) : [],
                created: ((meta.Created || '').match(/[\d-]+/) || [''])[0],
                started: ((meta.Started || '').match(/[\d-]+/) || [''])[0],
                due: ((meta.Due || '').match(/[\d-]+/) || [''])[0],
                completed: ((meta.Finished || '').match(/[\d-]+/) || [''])[0],
                tags: (meta.Tags || '').match(/#[\w-]+/g) || [],
                description: items.filter(i => i.t === 'text').flatMap(i => i.lines).map(noCR).join('\n').trim(),
                subtasks: [],
                notes: ''
            };
            const sub = items.find(i => i.t === 'subtasks');
            if (sub) sub.lines.slice(1).forEach(l => {
                const m = noCR(l).match(TASK_SUBTASK_RE);
                if (m) fields.subtasks.push({ completed: m[1] === 'x', text: m[2].trim() });
            });
            const notes = items.find(i => i.t === 'notes');
            if (notes) {
                const inline = noCR(notes.lines[0]).replace(/^\s*\*\*Notes\*\*\s*:/i, '');
                fields.notes = [inline, ...notes.lines.slice(1).map(noCR)].join('\n').trim();
            }
            return { fields, status: meta.Status };
        }

        // The values a task is saved from; compared with task._snap to find what changed
        function taskFields(task) {
            return {
                title: task.title,
                status: task.status,
                priority: task.priority || '',
                category: task.category || '',
                assignees: [...(task.assignees || [])],
                tags: [...(task.tags || [])],
                created: task.created || '',
                started: task.started || '',
                due: task.due || '',
                completed: task.completed || '',
                description: task.description || '',
                subtasks: (task.subtasks || []).map(s => ({ completed: !!s.completed, text: s.text })),
                notes: task.notes || ''
            };
        }

        function taskIsDirty(task) {
            return !!task._needsRewrite || JSON.stringify(taskFields(task)) !== JSON.stringify(task._snap);
        }

        function taskMetaValues(f) {
            return {
                Status: f.status, Priority: f.priority, Category: f.category, Assigned: f.assignees.join(', '),
                Created: f.created, Started: f.started, Due: f.due, Finished: f.completed, Tags: f.tags.join(' ')
            };
        }

        // Add a section made of a header and body lines at items[index], blank-line separated
        function insertTaskSection(items, index, type, headerLine, bodyLines, cr) {
            const prev = items[index - 1];
            const lines = [];
            if (prev.lines[prev.lines.length - 1].trim()) lines.push(cr);
            lines.push(headerLine, ...bodyLines);
            if (index < items.length) lines.push(cr);
            items.splice(index, 0, { t: type, lines });
        }

        // Rewrite the block of an edited task, touching only the fields that changed.
        // Returns the new block text and the old lines the edit meant to replace or remove.
        function patchTaskBlock(task) {
            const { items, tail } = tokenizeTaskBlock(task._raw);
            const cr = task._raw.includes('\r\n') ? '\r' : '';
            const was = task._snap;
            const now = taskFields(task);
            const removed = [];
            const drop = lines => lines.forEach(l => { if (l.trim()) removed.push(l); });

            if (now.title !== was.title) {
                drop(items[0].lines);
                items[0].lines = [items[0].lines[0].replace(/^(\s*###\s+TASK-\d+\s*\|\s*)[\s\S]*?(\r?)$/, (m, prefix, eol) => prefix + now.title + eol)];
            }

            // Meta lines: change only the "**Key**: value" pairs whose value changed
            items.forEach(i => { if (i.t === 'meta') { i.pairs = taskMetaPairs(i.lines[0]); i.orig = i.lines[0]; } });
            const metaItems = () => items.filter(i => i.t === 'meta');
            const groupOf = key => TASK_META_GROUPS.findIndex(g => g.includes(key));
            const wasValues = taskMetaValues(was), nowValues = taskMetaValues(now);
            TASK_META_KEYS.forEach(key => {
                const holder = metaItems().find(i => i.pairs.some(p => p.key === key));
                const needsStatusLine = key === 'Status' && !holder;
                if (nowValues[key] === wasValues[key] && !needsStatusLine) return;
                if (holder) {
                    const pair = holder.pairs.find(p => p.key === key);
                    if (nowValues[key]) pair.text = `**${key}**: ${nowValues[key]}`; else pair.gone = true;
                    holder.dirty = true;
                    return;
                }
                if (!nowValues[key]) return;
                const group = groupOf(key);
                const pair = { key, text: `**${key}**: ${nowValues[key]}` };
                const sameLine = TASK_META_GROUPS[group].length > 1 &&
                    metaItems().filter(i => i.pairs.some(p => TASK_META_GROUPS[group].includes(p.key))).pop();
                if (sameLine) {
                    const rank = k => TASK_META_GROUPS[group].indexOf(k);
                    let at = sameLine.pairs.findIndex(p => p.key && rank(p.key) > rank(key));
                    if (at < 0) at = sameLine.pairs.length;
                    sameLine.pairs.splice(at, 0, pair);
                    sameLine.dirty = true;
                } else {
                    const before = metaItems().filter(i => i.pairs.some(p => groupOf(p.key) >= 0 && groupOf(p.key) < group)).pop();
                    items.splice(items.indexOf(before || items[0]) + 1, 0, { t: 'meta', lines: [''], pairs: [pair], dirty: true, orig: null });
                }
            });
            metaItems().filter(i => i.dirty).forEach(i => {
                if (i.orig) drop([i.orig]);
                const pairs = i.pairs.filter(p => !p.gone);
                if (pairs.length) i.lines = [pairs.map(p => p.text).join(' | ') + cr];
                else items.splice(items.indexOf(i), 1);
            });

            // Description: replace the text, keep the blank lines around it
            if (now.description !== was.description) {
                const newLines = now.description ? now.description.split('\n').map(l => l + cr) : [];
                const [first, ...rest] = items.filter(i => i.t === 'text' && i.lines.some(l => l.trim()));
                if (first) {
                    let start = 0, end = first.lines.length;
                    while (start < end && !first.lines[start].trim()) start++;
                    while (end > start && !first.lines[end - 1].trim()) end--;
                    drop(first.lines.slice(start, end));
                    first.lines = [...first.lines.slice(0, start), ...newLines, ...first.lines.slice(end)];
                    rest.forEach(i => { drop(i.lines); i.lines = i.lines.filter(l => !l.trim()); });
                } else if (newLines.length) {
                    const lastMeta = metaItems().pop() || items[0];
                    items.splice(items.indexOf(lastMeta) + 1, 0, { t: 'text', lines: [cr, ...newLines, cr] });
                }
            }

            // Subtasks: keep non-checkbox lines and unchanged checkboxes as they are
            if (JSON.stringify(now.subtasks) !== JSON.stringify(was.subtasks)) {
                const line = st => `- [${st.completed ? 'x' : ' '}] ${st.text}${cr}`;
                const sub = items.find(i => i.t === 'subtasks');
                if (sub) {
                    const out = [sub.lines[0]];
                    let k = 0, anchor = -1;
                    sub.lines.slice(1).forEach(l => {
                        if (!TASK_SUBTASK_RE.test(l.replace(/\r$/, ''))) { out.push(l); return; }
                        const before = was.subtasks[k], after = now.subtasks[k++];
                        if (!after) { drop([l]); return; }
                        if (before && before.completed === after.completed && before.text === after.text) out.push(l);
                        else { drop([l]); out.push(line(after)); }
                        anchor = out.length;
                    });
                    if (anchor < 0) {
                        anchor = out.length;
                        while (anchor > 1 && !out[anchor - 1].trim()) anchor--;
                    }
                    now.subtasks.slice(k).forEach(st => out.splice(anchor++, 0, line(st)));
                    if (out.every((l, idx) => idx === 0 || !l.trim())) {
                        drop([out[0]]);
                        items.splice(items.indexOf(sub), 1);
                    } else {
                        sub.lines = out;
                    }
                } else if (now.subtasks.length) {
                    let at = items.findIndex(i => i.t === 'other' || i.t === 'notes');
                    if (at < 0) at = items.length;
                    insertTaskSection(items, at, 'subtasks', '**Subtasks**:' + cr, now.subtasks.map(line), cr);
                }
            }

            // Notes: replace everything after the header
            if (now.notes !== was.notes) {
                const notes = items.find(i => i.t === 'notes');
                const newLines = now.notes ? now.notes.split('\n').map(l => l + cr) : [];
                if (notes) {
                    drop(notes.lines);
                    if (newLines.length) {
                        let blanks = 1;
                        while (blanks < notes.lines.length && !notes.lines[blanks].trim()) blanks++;
                        notes.lines = ['**Notes**:' + cr, ...notes.lines.slice(1, blanks), ...newLines];
                    } else {
                        items.splice(items.indexOf(notes), 1);
                    }
                } else if (newLines.length) {
                    insertTaskSection(items, items.length, 'notes', '**Notes**:' + cr, newLines, cr);
                }
            }

            return { text: [...items.flatMap(i => i.lines), ...tail].join('\n'), removed };
        }

        // A task that was not read from a file (created in the app)
        function freshTaskBlock(task) {
            const pairs = (keys, f) => keys.map(k => taskMetaValues(f)[k] ? `**${k}**: ${taskMetaValues(f)[k]}` : '').filter(Boolean).join(' | ');
            const f = taskFields(task);
            let md = `### ${task.id} | ${task.title}\n**Status**: ${f.status}\n`;
            [['Priority', 'Category', 'Assigned'], ['Created', 'Started', 'Due', 'Finished'], ['Tags']].forEach(keys => {
                const line = pairs(keys, f);
                if (line) md += line + '\n';
            });
            if (f.description) md += `\n${f.description}\n`;
            if (f.subtasks.length) md += `\n**Subtasks**:\n${f.subtasks.map(s => `- [${s.completed ? 'x' : ' '}] ${s.text}`).join('\n')}\n`;
            if (f.notes) md += `\n**Notes**:\n${f.notes}\n`;
            return md + '\n';
        }

        // Block text of one task, plus the old lines an edit replaced
        function serializeTaskBlock(task) {
            if (task._raw === undefined) return { text: freshTaskBlock(task), removed: [] };
            if (!taskIsDirty(task)) return { text: task._raw, removed: [] };
            return patchTaskBlock(task);
        }

        // Serialize a list of tasks; `commit` is what was read from the file (see commitTasks)
        function serializeTasks(list, commit) {
            const removed = [];
            const blocks = list.map(task => {
                const r = serializeTaskBlock(task);
                removed.push(...r.removed);
                return { task, text: r.text };
            });
            // Tasks that left the list (deleted, archived, restored) take their lines with them
            const present = new Set(list);
            ((commit && commit.tasks) || []).forEach(c => { if (!present.has(c.task)) removed.push(...c.raw.split('\n')); });
            return { blocks, removed };
        }

        function joinTaskBlocks(texts) {
            const endWithBlankLine = text => {
                if (!text.endsWith('\n')) text += '\n';
                return /\n[ \t]*\r?\n$/.test(text) ? text : text + (text.endsWith('\r\n') ? '\r\n' : '\n');
            };
            return texts.map((text, i) => i === texts.length - 1 ? text : endWithBlankLine(text)).join('');
        }

        // Remember what a file looked like once read or written
        function commitTasks(list) {
            list.forEach(task => { task._snap = taskFields(task); task._needsRewrite = false; });
            return { tasks: list.map(task => ({ task, raw: task._raw })) };
        }

        // Non-blank lines of oldText that neither survive in newText nor were meant to change
        function findLostLines(oldText, newText, removed) {
            const key = l => l.replace(/\s+$/, '');
            const need = new Map();
            const count = (text, sign) => text.forEach(l => { if (l.trim()) need.set(key(l), (need.get(key(l)) || 0) + sign); });
            count(oldText.split('\n'), 1);
            count(removed, -1);
            count(newText.split('\n'), -1);
            return [...need].filter(([, n]) => n > 0).map(([line]) => line);
        }

        // ----- Config part of kanban.md -----
        function configLines() {
            return {
                title: config.boardTitle,
                lastTaskId: String(config.lastTaskId),
                Columns: config.columns.map(c => `${c.name} (${c.id})`).join(' | '),
                Categories: config.categories.join(', '),
                Users: config.users.join(', '),
                Priorities: config.priorities.join(' | '),
                Tags: config.tags.map(t => '#' + t).join(' ')
            };
        }

        // Change only the config lines whose value changed, in the text read from the file
        function patchPreamble(preamble, was) {
            const now = configLines();
            const removed = [];
            let text = preamble;
            if (now.title !== was.title) {
                text = text.replace(/^#[ \t]+.*/, m => { removed.push(m); return `# ${now.title}`; });
            }
            if (now.lastTaskId !== was.lastTaskId) {
                if (/<!-- Config: Last Task ID: \d+ -->/.test(text)) {
                    text = text.replace(/<!-- Config: Last Task ID: \d+ -->/, m => { removed.push(m); return `<!-- Config: Last Task ID: ${now.lastTaskId} -->`; });
                } else {
                    text = text.replace(/\n/, `\n\n<!-- Config: Last Task ID: ${now.lastTaskId} -->\n`);
                }
            }
            ['Columns', 'Categories', 'Users', 'Priorities', 'Tags'].forEach(key => {
                if (now[key] === was[key]) return;
                const re = new RegExp(`^\\*\\*${key}\\*\\*:.*`, 'm');
                if (re.test(text)) {
                    text = text.replace(re, m => { removed.push(m); return `**${key}**: ${now[key]}`; });
                } else {
                    // No such line yet: add it before the "---" that closes the configuration
                    const end = text.search(/^---\s*$/m);
                    const line = `**${key}**: ${now[key]}\n\n`;
                    text = end >= 0 ? text.slice(0, end) + line + text.slice(end) : text + '\n' + line;
                }
            });
            return { text, removed };
        }
