# Memory safety

- Run Node commands with `NODE_OPTIONS=--max-old-space-size=4096` unless the user approves a higher limit.
- Before a long or data-heavy job, estimate memory use. Stream or sample data; do not load whole datasets into memory.
- Run long commands with a timeout and check their process-tree RSS every 2–3 seconds. Stop any process started for the task if it exceeds 4 GB, and tell the user.
- When a task ends, stop background processes started for it, including dev servers, watchers, workers, and persistent runtimes. Check for orphaned child processes.
- Avoid large temporary files and repeated rewrites. Tell the user before starting a job expected to write more than about 1 GB.
- Use `~/bin/memguard` for heavy commands. It must monitor only the process group it starts, default to a 4 GB RSS limit, accept a configurable limit, and stop that group if the limit is exceeded.


# Windows event searches

Use consolidated `WinEventLog` or `XmlWinEventLog` sourcetypes in Searchbase,
embedded dashboard SPL and setup checks. Filter channels with the actual
`source` value, for example `sourcetype=WinEventLog source=WinEventLog:Security`.
Never append a channel or `:*` to the sourcetype. Preserve intentional
cross-channel searches. Check matching dashboard queries and run
`python3 scripts/lint_spl_antipatterns.py` after changing Windows searches.

# Customer documentation

- Keep release notes, including historical entries, focused on customer capabilities, fixes, compatibility, supported runtime configuration and required upgrade actions.
- Do not add notes about repository changes, build scripts, branch/commit workflow, build allocation, version stamping, tests, packaging or publication tooling. Maintain those instructions in maintainer documentation outside release notes.
- Keep the in-app guide version and newest release entry aligned with VERSION. Preserve customer-relevant historical changes, upgrade actions and support version/build identifiers.
- Review both the package README release-notes section and the in-app User Guide history; run the customer documentation contract before delivery.

## Start the next development cycle

After tagging a release, start the next cycle locally from the tagged commit on `dev/<version>`. By default, advance the patch number by 10 unless the maintainer specifies another version. Reuse an existing cycle branch and preserve work in progress. Update VERSION, the package README, and the in-app guide together. Mark the new entry unreleased until customer-facing changes are ready. Validate the guide history, commit the rollover locally, and deploy the developer profile to Forge. Push only when requested.
