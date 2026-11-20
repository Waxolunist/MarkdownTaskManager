        // Defaults and de-duplication of the config lists, then the config part written from scratch
        // (new board, or a legacy file being migrated to V2).
        function freshPreamble() {
            // The Format marker makes V2 detection unambiguous (vs a legacy column named "Tasks").
            // Preserve the user's H1 title (default "Kanban Board") instead of hardcoding it.
            const boardTitle = (config.boardTitle && config.boardTitle.trim()) || 'Kanban Board';
            let md = `# ${boardTitle}\n\n<!-- Config: Last Task ID: ${config.lastTaskId} -->\n<!-- Format: v2 -->\n\n`;

            // The config lists (Categories / Users / Tags) keep ONLY the user-configured values.
            // Values that appear only on tasks are NOT folded back in here — doing so made these
            // lines grow without bound on every save (every tag/category/user ever used stuck
            // forever). Autocomplete still surfaces task-derived values: extractUniqueValues()
            // unions config + active + archived tasks at runtime.
            config.categories = [...new Set(config.categories || [])];
            config.users = [...new Set(config.users || [])];
            config.tags = [...new Set(config.tags || [])];

            // Ensure defaults exist
            if (config.categories.length === 0) {
                config.categories = ['Frontend', 'Backend', 'Design', 'DevOps', 'Tests', 'Documentation'];
            }
            if (config.users.length === 0) {
                config.users = ['@user (User)'];
            }
            if (config.priorities.length === 0) {
                config.priorities = ['🔴 Critical', '🟠 High', '🟡 Medium', '🟢 Low'];
            }
            if (config.tags.length === 0) {
                config.tags = ['bug', 'feature', 'ui', 'backend', 'urgent', 'refactor', 'docs', 'test'];
            }

            // Add config section
            md += `## ⚙️ Configuration\n\n`;
            md += `**Columns**: ${config.columns.map(c => `${c.name} (${c.id})`).join(' | ')}\n\n`;
            md += `**Categories**: ${config.categories.join(', ')}\n\n`;
            md += `**Users**: ${config.users.join(', ')}\n\n`;
            md += `**Priorities**: ${config.priorities.join(' | ')}\n\n`;
            md += `**Tags**: ${config.tags.map(t => '#' + t).join(' ')}\n\n`;
            md += `---\n\n`;

            // V2: a single "## Tasks" section. Each task carries its own **Status** field
            // (= its column), and its order in the file equals its order in tasks[] (= its rank
            // within its column).
            md += `## Tasks\n\n`;
            return md;
        }

        // The whole kanban.md as it should be written, built from what was read:
        //  - the text before the first task, patched only where the config changed
        //  - each task block: verbatim when untouched, patched line by line when edited
        //    (moving a card changes only its **Status** line and its position)
        // `removed` lists the old lines this change meant to replace or drop; `lost` the lines
        // that would disappear without that being intended (the caller must then not save).
        function serializeBoard() {
            const commit = kanbanCommit;
            let preamble, removed = [];
            if (commit && commit.v2) {
                const patched = patchPreamble(commit.preamble, commit.configSnap);
                preamble = patched.text;
                removed.push(...patched.removed);
                if (!commit.tasks.length && tasks.length && !/\n[ \t]*\r?\n$/.test(preamble)) preamble += '\n';
            } else {
                preamble = freshPreamble();
            }
            const serialized = serializeTasks(tasks, commit);
            removed.push(...serialized.removed);
            const md = preamble + joinTaskBlocks(serialized.blocks.map(b => b.text));
            let lost = [];
            if (commit) {
                const before = commit.v2 ? commit.content : commit.tasks.map(c => c.raw).join('');
                lost = findLostLines(before, md, removed);
            }
            return { md, preamble, blocks: serialized.blocks, lost };
        }

        function generateMarkdown() {
            return serializeBoard().md;
        }

        // Remember what was written, so the next save patches against it
        function commitBoardWrite(result) {
            result.blocks.forEach(b => { b.task._raw = b.text; });
            kanbanCommit = { v2: true, content: result.md, preamble: result.preamble, configSnap: configLines(), ...commitTasks(tasks) };
        }

        // Show notification
