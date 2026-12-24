# Writing skills, specialists and commands

All are folders with a `SKILL.md`, because that is what Lovable imports:

```
---
name: build-color-system
description: "Use when ..."
---
```

- The name uses small letters, numbers and hyphens, up to 64 characters, equal to the folder.
- The description begins with "Use when" and names the problem as the user would.
- Four to six steps, the usual trap, and the proof to show at the end. One page.
- Prices, limits and menus change. Send Lovable to its official documentation instead of writing numbers.
- Code needs a test in `tests/`. SQL runs on a real Postgres there.

| Kind | Folder | Name |
|---|---|---|
| Skill | `skills/` | `build-color-system` |
| Specialist | `agents/` | `role-website-designer` |
| Command | `commands/` | `go-site` |

A specialist says where to look first, how to work, which mistake to catch, what to answer and what comes next. A command joins existing skills and specialists, and says when the job is done.
