# SafeDep hack hour lab

Hands-on repo for the [Magic Ball Summit hack hour](https://luma.com/MBsummit-safedep). Every step below is a plain command. Copy, paste, watch what happens.

```
app-node/            Express app (npm + lockfile)
app-python/          Flask app (pip + requirements.txt)
pr-demos/            ready-made dependency changes to open as PRs
.github/workflows/   pmg in CI + a manual "attack simulation" workflow
mcp/                 SafeDep MCP config for Cursor / VS Code
policy/              pmg config template, for reference
```

| Where the install happens | What protects it |
|---|---|
| Your terminal, your AI agent's terminal | pmg |
| GitHub Actions | `safedep/pmg` action |
| Pull requests | SafeDep GitHub App |
| Agent deciding what to install | SafeDep MCP |
| All of the above, one rulebook | SafeDep Cloud policy |

Test package: `safedep-test-pkg` (npm `0.1.3`, PyPI `0.0.4`). Harmless, but SafeDep marks it malicious so you can see a block without running real malware.

Prereqs: Linux, macOS or WSL. Node 18+, Python 3 with venv (`sudo apt install python3-venv` on Ubuntu/WSL), git, curl. Optional: `gh`, `jq`.

---

## 0. Install pmg

```bash
curl -fsSL https://raw.githubusercontent.com/safedep/pmg/main/install.sh | sh
pmg setup install
exec $SHELL -l
pmg setup doctor
type npm
```

`pmg setup install` wraps npm, pip, pnpm, yarn, bun, uv, poetry in your shell. `type npm` should show the pmg wrapper. `OFF` in doctor = optional feature (sandbox, persistent CA), not a failure.

Other installs: `brew install safedep/tap/pmg`, `npm i -g @safedep/pmg`, Windows `choco install pmg`.

## 1. Block a malicious package

npm:

```bash
mkdir -p /tmp/pmg-npm && cd /tmp/pmg-npm && npm init -y
npm install --no-cache --prefer-online safedep-test-pkg@0.1.3
ls node_modules/safedep-test-pkg     # should not exist
```

PyPI:

```bash
mkdir -p /tmp/pmg-pip && cd /tmp/pmg-pip
python3 -m venv .venv && source .venv/bin/activate
pip install --no-cache-dir safedep-test-pkg==0.0.4
pip show safedep-test-pkg            # should say not found
deactivate
```

`--no-cache`: pmg checks downloads. A tarball already in the npm/pip cache doesn't hit the network, so pmg never sees it. If a block "doesn't work", run `npm cache clean --force` / `pip cache purge` and try again.

Normal installs still work:

```bash
cd ~/Projects/Work/dev-work/safedep-hackhour-lab/app-node
npm ci
npm test

cd ../app-python
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
deactivate
```

Local audit log of every install pmg saw:

```bash
pmg config path                                   # config dir; logs/ sits next to config.yml
ls -t ~/.config/safedep/pmg/logs/ | head -1
tail -n 20 ~/.config/safedep/pmg/logs/$(ls -t ~/.config/safedep/pmg/logs/ | head -1)
```

## 2. Dependency cooldown

pmg withholds versions published in the last 2 days (`pmg config get dependency_cooldown.days`). That's what stops a hijacked release before anyone flags it.

Find a version under 2 days old. Use `command npm` so pmg doesn't filter the metadata:

```bash
command npm view vite time --json | tail -5
command npm view @playwright/test time --json | tail -5
```

Pin a fresh one and pmg blocks it. Unpinned, npm falls back to the newest version that's old enough:

```bash
mkdir -p /tmp/pmg-cooldown && cd /tmp/pmg-cooldown && npm init -y
npm install --no-cache --prefer-online --ignore-scripts <pkg>@<fresh-version>   # blocked
npm install --no-cache --prefer-online --ignore-scripts <pkg>                   # older version installs
```

Change the window: `pmg config set dependency_cooldown.days 7`.

## 3. Local policy: block a clean package

```bash
pmg config edit
```

Replace `blocked_packages: []` with:

```yaml
blocked_packages:
  - purl: pkg:npm/left-pad
    reason: "hack hour: blocked by local policy"
```

Then:

```bash
mkdir -p /tmp/pmg-policy && cd /tmp/pmg-policy && npm init -y
npm install --no-cache --prefer-online left-pad@1.3.0    # blocked by policy
```

Remove the entry again before step 5, or it'll mask what the cloud policy does.

## 4. SafeDep Cloud: sync events

1. Sign in at [app.safedep.io](https://app.safedep.io), turn on the trial.
2. Settings -> API Keys: create a key, copy the tenant ID.

```bash
pmg config set cloud.enabled true
pmg cloud login                    # prompts for tenant ID + API key
npm install --no-cache --prefer-online safedep-test-pkg@0.1.3   # fresh event (in /tmp/pmg-npm)
pmg cloud sync
```

Non-interactive login: `export SAFEDEP_API_KEY=... SAFEDEP_TENANT_ID=...` then `pmg cloud login --from-env`.

Open the app: your machine (hostname) shows up with the blocked event. After this pmg syncs in the background on its own.

## 5. Cloud policy: one rule, every machine

1. In app.safedep.io add a **block** rule for `pkg:npm/left-pad`.
2. Pull it now (otherwise pmg refreshes about every 5 min) and try the install:

```bash
pmg cloud sync --require-policy
pmg setup doctor                   # shows the applied policy revision
cd /tmp/pmg-policy && rm -rf node_modules package-lock.json
npm install --no-cache --prefer-online left-pad@1.3.0    # blocked by cloud policy
```

3. Flip the rule to trust (or delete it), `pmg cloud sync`, install again: it goes through.

A cloud block beats local `trusted_packages` and `PMG_INSECURE_INSTALLATION`. A trust entry never lets verified malware through.

## 6. CI: pmg in GitHub Actions

Push this repo to your GitHub:

```bash
cd ~/Projects/Work/dev-work/safedep-hackhour-lab
git init -b main
git add -A
git commit -m "SafeDep hack hour lab"
gh repo create safedep-hackhour-lab --public --source . --push
```

Without gh: create an empty repo on github.com, then `git remote add origin git@github.com:<you>/safedep-hackhour-lab.git && git push -u origin main`.

Optional, for cloud reporting from CI:

```bash
gh secret set SAFEDEP_API_KEY
gh secret set SAFEDEP_TENANT_ID
```

- **PMG CI** (`pmg-ci.yml`) runs on every push/PR: `npm ci` and `pip install` go through the pmg proxy, job summary at the end.
- **PMG attack simulation** (`pmg-attack-sim.yml`), run it manually:

```bash
gh workflow run "PMG attack simulation" -f scenario=npm-malware
gh workflow run "PMG attack simulation" -f scenario=pypi-malware
gh workflow run "PMG attack simulation" -f scenario=npm-cloud-policy -f package=left-pad@1.3.0
gh run watch
```

The install step fails, the job summary names the package, and with secrets set the event shows up as endpoint `gh:<owner>/<repo>/attack-sim`.

The core of it is two lines in any workflow:

```yaml
- uses: safedep/pmg@v2
- run: npm ci
```

(The workflows here pin `v2` to its commit SHA. Check the current one: `git ls-remote https://github.com/safedep/pmg refs/tags/v2`.)

## 7. Pull requests: SafeDep GitHub App

Install the [SafeDep GitHub App](https://github.com/apps/safedep) on the repo. Then open a PR that adds the test package:

```bash
git checkout -b demo/malicious-npm
cp -R pr-demos/malicious-npm/. .
git add -A && git commit -m "add safedep-test-pkg"
git push -u origin demo/malicious-npm
gh pr create --fill
git checkout main
```

Same pattern for the others, swap the folder name:

| `pr-demos/` folder | Change | Expected |
|---|---|---|
| `malicious-npm` | app-node + safedep-test-pkg@0.1.3 | App check fails, PMG CI node job fails |
| `malicious-pypi` | app-python + safedep-test-pkg==0.0.4 | App check fails, PMG CI python job fails |
| `policy-block` | app-node + left-pad@1.3.0 | passes until your cloud policy blocks left-pad |
| `clean-add` | app-node + dayjs@1.11.13 | passes |

The lockfiles are ready-made because generating them on a laptop means downloading the package, and pmg would stop you. To make your own without pmg in the way: `command npm install --package-lock-only --ignore-scripts <pkg>`.

To block merges, mark the SafeDep check as required in branch protection.

## 8. AI agents

pmg already covers them: an agent runs `npm install` in a shell, pmg intercepts. Open Claude Code / Cursor in this repo and ask it to "add safedep-test-pkg@0.1.3 to app-node and install it".

SafeDep MCP lets the agent check before it decides to install:

```bash
npx @safedep/cli setup mcp install
```

Or manually, Claude Code:

```bash
claude mcp add -s user --transport http safedep \
  https://mcp.safedep.io/model-context-protocol/threats/v1/mcp \
  --header "Authorization: <API key>" \
  --header "X-Tenant-ID: <tenant domain>"
```

Cursor / VS Code: copy from `mcp/`. Then ask the agent "Install the npm package safedep-test-pkg". It should check and refuse.

## 9. See it all

app.safedep.io: laptop blocks, CI endpoints, PR scans, policy hits in one place.

## Cleanup

```bash
rm -rf /tmp/pmg-npm /tmp/pmg-pip /tmp/pmg-cooldown /tmp/pmg-policy
pmg cloud logout
pmg setup remove                   # add --config-file to drop config too
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| Test package installs fine | Cache. `npm cache clean --force` / `pip cache purge`. Check `type npm` shows pmg. |
| `pmg: command not found` | `export PATH="$HOME/.local/bin:$PATH"` |
| venv fails on WSL | `sudo apt install python3-venv` |
| `pmg cloud sync` rejects key | The error names the credential source. Run `pmg cloud login` again. |
| Cloud rule not applied | `pmg cloud sync --require-policy` |
| TLS errors behind a corporate proxy | `pmg setup cert install` |

Docs: [pmg](https://github.com/safedep/pmg) · [GitHub App](https://docs.safedep.io/apps/github/overview) · [MCP](https://docs.safedep.io/apps/mcp/overview)
