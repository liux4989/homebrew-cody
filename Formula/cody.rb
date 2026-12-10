class Cody < Formula
  desc "Bootstrap the API-authorized Cody runtime and native host integrations"
  homepage "https://github.com/liux4989/homebrew-cody"
  # This version identifies only the bootstrap, never an authorized Cody runtime.
  url "https://github.com/liux4989/homebrew-cody/releases/download/bootstrap-v2.0.0/cody-bootstrap-2.0.0.tar.gz"
  version "2.0.0"
  sha256 "fbe3124e71e05ac802c57e376e8c6e91997e744438c0622e8a94927168b3b40e"

  depends_on :macos
  depends_on "node@22"
  depends_on "gh"

  def install
    libexec.install "bootstrap-cody.mjs"
    (bin/"cody").write <<~SH
      #!/bin/sh
      # Keep Homebrew's keg-only Node private to Cody, not the user's default.
      export PATH="#{Formula["node@22"].opt_bin}:#{Formula["gh"].opt_bin}:$PATH"
      exec "#{Formula["node@22"].opt_bin}/node" "#{libexec}/bootstrap-cody.mjs" "$@"
    SH
  end

  def caveats
    <<~EOS
      Install the redesigned Worker runtime and Amp plugin:
        "$(brew --prefix)/bin/cody" update
      Use that same launcher with pair to enroll a host in Cody.
      GitHub authentication and read access to liux4989/cody are required.
      If prompted, run: gh auth login --hostname github.com
      Homebrew installs prerequisites; it never signs in for you.
      brew upgrade updates the bootstrap. Use cody update to activate the runtime.
      brew uninstall cody leaves your runtime and saved sessions intact.
    EOS
  end
end
