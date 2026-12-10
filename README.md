# Cody Homebrew tap

Install the Cody bootstrap on macOS:

```sh
brew install liux4989/cody/cody
"$(brew --prefix)/bin/cody" update
```

Existing users must run `brew update && brew upgrade liux4989/cody/cody` first. Check that `brew list --versions cody` shows 2.0.0. The explicit launcher path avoids running an older `cody` from your PATH.

The tap and pinned bootstrap archive are public. Installing them does not require
GitHub credentials or access to the private Cody source repository. Homebrew
installs Node 22 and GitHub CLI dependencies without changing your default Node.

The runtime and its publication remain private. If GitHub CLI has no login, run:

```sh
gh auth login --hostname github.com
```

Your account must have read access to `liux4989/cody`. The bootstrap never signs
in automatically, and Homebrew installation does not configure a native host.

## Runtime authority

A bootstrap version identifies only installer code. The launcher reads the deployed redesign API's protocol 3 release index, checks both archive digests and embedded source revisions, then reads the index again before activating the pair. It installs the runtime and Amp directory plugin under `~/.local/share/cody/redesign`. Codex uses its installed native CLI. The launcher does not migrate legacy sessions or configure hosts automatically.

Use `cody update` for runtime updates; `brew upgrade` updates only the bootstrap.
Uninstalling the formula leaves the separately managed runtime and saved sessions
intact.

## Bootstrap maintenance

Public bootstrap source is in `bootstrap/bootstrap-cody.mjs`. It is copied from
`connector/stable/bootstrap-cody.mjs` in the Cody product repository. Keep both copies
aligned when changing bootstrap behavior. Do not copy runtime code, credentials
or private release assets into this repository.

Publish bootstrap changes under a new immutable `bootstrap-vMAJOR.MINOR.PATCH`
tag and attach a tar archive containing only `bootstrap-cody.mjs`. Update the
formula's URL, version and SHA-256 to those exact published bytes. Never replace
an existing archive. Bootstrap publication is separate from Cody runtime releases
and does not request or authorize an API deployment.
