# Hindsight coach

**See what you keep repeating to Claude Code, and fix it once.**

[![You type the same request on three days. One command finds it, you accept a rule, and every new chat in that project starts with it](docs/demo.gif)](https://shurutech.github.io/hindsight-coach/)

**[▶ Watch it with sound](https://shurutech.github.io/hindsight-coach/)** (42 seconds, voice and optional captions) or [try the example](https://shurutech.github.io/hindsight-coach/example.html). The terminal and the report are recordings of a real run on a made-up bakery project, sped up; the other scenes are illustrations.

Your past Claude Code sessions already show what slows you down. Hindsight coach reads them and opens a page with the few changes worth making next, each backed by your own prompts:

- **Rules** you keep typing, ready to add to CLAUDE.md
- **Skills** drafted from work you repeat, or improvements to skills you have
- **One habit at a time to learn**, practised on your real work
- **Prompts that took an extra round**, rewritten with the missing detail highlighted, and only when the detail was something only you knew

There is no score. When Claude was at fault, the page says so.

## Install

You need [Claude Code](https://code.claude.com/docs/en/setup) and [Node 18 or newer](https://nodejs.org).

```
claude plugin marketplace add shurutech/hindsight-coach
claude plugin install hindsight-coach@hindsight-coach
```

Then, inside Claude Code:

```
/hindsight-coach:hindsight-coach          this project, last 30 days
/hindsight-coach:hindsight-coach 60 all   every project, last 60 days
```

Reply `accept 1, reject 2` to act on what you see. If you have a better idea, press the pencil on the card and write it there, or reply `change 3: your idea`. Claude shows you the result before saving it. No skill or CLAUDE.md is changed until you agree.

## Privacy

- The report is saved only on your computer. The plugin has no server and makes no network calls.
- To write the report, your past prompts and parts of Claude's replies are sent again to your AI provider, under the account you are using. They also become part of that new session's saved transcript.
- Some common password and key formats are masked, not all. Names and client details are not.
- A second file, `report-to-share.html`, leaves out your quoted prompts and project labels. Read it before sending: Claude's own sentences may repeat or hint at them.
- While it works, Claude writes its findings to a `.hindsight-coach` folder in your home folder, because Claude Code protects its own. The script moves each file out at once.
- Working files are deleted once the report is made. If a run is cut off, they stay until the next run. The latest report, its shareable copy, its suggestions and your choices stay in the plugin's data folder, which Claude Code removes with the last uninstall unless you keep the data.

## How it avoids making things up

Claude points at prompts. A script fills in every quote, date and count shown as evidence, and drops any skill without evidence from three sessions and any rule or learning step without evidence from two. Before that, a second reader sees each claim beside the conversation around every quote, and quotes that do not prove the claim stop counting. New skills are written by the script exactly as shown on the page, run only when you type their name, and never overwrite a skill you have. The advice itself is Claude's reading and can be wrong.

## Limits

- Claude Code deletes terminal sessions after 30 days by default. Raise `cleanupPeriodDays` in your settings to look back further.
- The session file format is internal to Claude Code and can change. The report says when saved lines are damaged, but a renamed format could be missed.
- It sees sessions on this computer only, not claude.ai or cloud sessions.
- Tested on macOS. Windows and Linux are expected to work and have not been tested yet.

## Develop

```
node --test test/*.test.mjs
claude --plugin-dir .
```

Open source under the [MIT licence](LICENSE). Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).
