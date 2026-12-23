# Contributing

Bug reports, ideas and pull requests are welcome. Please follow the [code of conduct](CODE_OF_CONDUCT.md), and read [Security](SECURITY.md) before reporting a leak.

**Report a bug.** Open an issue with what you ran, what you saw and what you expected, plus your system and Claude Code version. Never paste your own report or prompts: they can hold private work. Rebuild the problem with made-up text.

**Try your change.**

```
git clone https://github.com/shurutech/hindsight-coach
cd hindsight-coach
node --test test/
claude plugin validate . --strict
claude --plugin-dir .
```

**Send it.** Fork the repo, make a branch, and open a pull request against `main`. For anything bigger than a fix, open an issue first so we can agree on it.

**Keep it small and safe.**

- One script, no dependencies, Node 18 or newer.
- Nothing about a person's sessions leaves their computer except through their own Claude session.
- Every suggestion shows the prompts that prove it, and nothing changes without a yes.
- A fix comes with a test that fails without it.
- Test on a made-up project. Windows and Linux are not tested yet, so reports from there help most.

By contributing you agree that your work is shared under the [MIT licence](LICENSE).
