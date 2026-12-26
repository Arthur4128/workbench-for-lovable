<p align="center">
  <img src="assets/hero.svg" alt="Workbench for Lovable: 53 specialists, 130 skills, 42 commands and 6 checks" width="100%" />
</p>

<p align="center"><strong>Language:</strong> <a href="README.md">English</a> | <a href="docs/pt-BR/README.md">Português (Brasil)</a></p>

<p align="center">
  <a href="https://github.com/Arthur4128/workbench-for-lovable/actions/workflows/ci.yml"><img src="https://github.com/Arthur4128/workbench-for-lovable/actions/workflows/ci.yml/badge.svg" alt="Tests" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
  <a href="https://github.com/Arthur4128/workbench-for-lovable/stargazers"><img src="https://img.shields.io/github/stars/Arthur4128/workbench-for-lovable?style=flat" alt="GitHub stars" /></a>
</p>

# Workbench for Lovable

**130 skills, 53 specialists, 42 commands and 6 automatic checks for [Lovable](https://lovable.dev).**

Lovable builds an app quickly. The hard part comes next: the same error for the fifth time, data that everybody can read, a page that looks like all the others, credits that disappear. This workbench is about that part.

**Stuck right now?** Import only [`commands/go-stuck`](commands/go-stuck), type `/go-stuck` and describe the problem. You can add the rest later.

[Install](#-install) · [Start using](#-start-using) · [What's inside](#-whats-inside) · [Catalogue](CATALOGUE.md) · [Troubleshooting](TROUBLESHOOTING.md)

## 🚀 Install

You do not need all 225. Add these first:

`go-stuck` · `stop-the-loop` · `go-protect` · `write-rls-rules` · `test-as-attacker` · `go-real` · `remove-placeholder-data` · `go-publish` · `prepare-to-publish` · `role-second-opinion`

1. In Lovable, open the skills page in the settings and choose to import from GitHub.
2. Paste the address of the skill's folder. Example:
   `https://github.com/Arthur4128/workbench-for-lovable/tree/main/commands/go-stuck`
3. In the project chat type `/go-stuck` and describe the problem.

Personal skills are only yours. Workspace skills are for the whole team and need an owner or admin.

## 💬 Start using

| You want | Type |
|---|---|
| An excellent website with its own identity | `/go-site` |
| An app with a solid base | `/go-app` |
| Fewer visual bugs and safe contrast | `/go-polish` |
| Scroll stories, transitions, 3D | `/go-motion` |
| Images that look like one family | `/go-images` |
| An advert, demonstration or social video | `/go-video` |
| A marketing plan, adverts, posts, emails | `/go-market` |

Lovable creates the images and videos and can manage Google and Meta adverts. These skills direct that work: storyboard, one style, true claims, contrast by numbers, and your approval before spending. Lovable has no tool for email campaigns, so those need an outside service.

More in [examples](examples/README.md).

## 📦 What's inside

```
workbench-for-lovable/
├── agents/       53 specialists, called with /role-...
├── skills/       130 ways of working, one folder each
├── commands/     42 complete jobs, called with /go-...
├── guards/       6 checks that run on GitHub
├── rules/        short rules to put in your project
├── docs/         guides and translation
├── examples/     requests to copy
├── tests/        run the checks and the code in the skills
└── CATALOGUE.md  everything, with one line each
```

## 🧠 Key concepts

| | What it is | How it starts |
|---|---|---|
| 🧑‍🔧 **Specialist** | A designer, video director, database expert... Each knows where to look first, which mistake to catch and what to do next. **Five bring a tested query that finds faults in the database** | `/role-website-designer` |
| 📚 **Skill** | How to do one kind of work: steps, the usual trap, proof to show. **57 are advanced** | Lovable chooses it, or you type `/name` |
| ⌨️ **Command** | A complete job that joins the others | `/go-site` |
| 🛡️ **Check** | Looks at each change on GitHub | By itself, after you copy it |

In Lovable all of the first three are installed as skills. The folders only keep them organised.

## ⭐ The advanced part

For when the app is real and has customers. Some examples:

| Problem | Skill |
|---|---|
| Security rules make every page slow | `tune-rls-performance` |
| Two people book the same time | `prevent-overlaps` |
| The credit balance is wrong | `build-credit-ledger` |
| A payment notice arrives twice | `process-webhooks-once` |
| A user can give themselves the paid plan | `protect-columns` |
| AI reads a page that gives it orders | `contain-prompt-injection` |

**The examples are not decoration.** The tests take the SQL out of the skills, run it on a real Postgres, and then try to break it: read another person's data, spend more than the balance, book the same time. The TypeScript is run too. The file storage example needs a real project and is not run, and neither are the CSS, HTML and text examples.

## 🛡️ The six checks

For projects [synced with GitHub](https://docs.lovable.dev/integrations/github):

1. Copy [`guards/check.mjs`](guards/check.mjs) to `guards/check.mjs` in your project.
2. Copy [`guards/lovable-guards.yml`](guards/lovable-guards.yml) to `.github/workflows/lovable-guards.yml`.

| Check | Finds |
|---|---|
| `secret-in-file` | Known kinds of keys in the code |
| `secret-in-browser` | Secrets in names starting with `VITE_` |
| `table-without-rls` | Tables without row-level security |
| `open-write` | Rules that let everybody write |
| `unsafe-definer` | Functions with the owner's rights and no fixed `search_path` |
| `leftover` | `debugger`, `test.only`, unresolved conflicts |

They read files and send nothing. They read migrations in order, so a later correction counts. They complement Lovable's own Security page and do not replace it.

You can also copy [`rules/AGENTS.md`](rules/AGENTS.md) to the root of the project: eight short rules that Lovable reads with every message.

## 📖 Guides

| Guide | For |
|---|---|
| [Catalogue](CATALOGUE.md) | Finding the right skill, specialist or command |
| [Examples](examples/README.md) | Requests to copy |
| [Writing skills](docs/WRITING-SKILLS.md) | Creating your own |
| [Troubleshooting](TROUBLESHOOTING.md) | When something does not import or work |
| [Changelog](CHANGELOG.md) | What changed |

## ⚠️ Honest notes

- Lovable has **no custom agents or hooks**. Here the specialists are skills that change the point of view, and the checks run on GitHub, **after** the change. They warn; they do not stop Lovable from editing.
- **Tested:** the format of all skills, the checks, and the code examples. Run `npm install` and `npm test` (Node.js 24 or newer). The test database has a single connection, so two people at exactly the same moment were not simulated.
- **Not yet tested:** importing each skill in a real account, and whether results improve. [Tell us what happened](https://github.com/Arthur4128/workbench-for-lovable/issues).
- Lovable changes often. Skills send it to the official documentation when prices, plans or limits matter.
- Using skills consumes credits like any message.

## 🧪 Running tests

```
npm install
npm test
```

## 🤝 Contributing

Ideas, corrections and reports of failure are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

The most useful thing you can send is a real case: what you asked, what Lovable did, and what went wrong. If the workbench helped you, a star helps other people find it.

## 📄 License

[MIT](LICENSE). Made by [Arthur4128](https://github.com/Arthur4128). Not affiliated with Lovable.
