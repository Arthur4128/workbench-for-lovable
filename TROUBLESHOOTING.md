# Troubleshooting

**The import fails.** Use the address of the folder, not of the file. It must contain `SKILL.md`:
`https://github.com/Arthur4128/workbench-for-lovable/tree/main/commands/go-site`

**I cannot add it for the whole team.** Workspace skills need an owner or admin. Personal skills do not.

**A command mentions a skill that I do not have.** It still works, with less detailed instructions. Import that skill too for the full result.

**Lovable does not choose the skill by itself.** Type its name: `/go-site`.

**The check fails on GitHub.** Open the result: it shows file, line and reason. If it shows a key, replace that key at the provider first. Deleting the line is not enough.

**The check does not run.** Compare the paths: `guards/check.mjs` and `.github/workflows/lovable-guards.yml`.

**Something in Lovable has changed.** Its [documentation](https://docs.lovable.dev) is right, not this project. Please tell us.

Still stuck? [Open an issue](https://github.com/Arthur4128/workbench-for-lovable/issues) without passwords, keys or customer data.
