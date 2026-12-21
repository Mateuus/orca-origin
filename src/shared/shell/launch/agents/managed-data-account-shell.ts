// ORCA-ORIGIN: os três scripts também reaplicam o XDG_CONFIG_HOME de um perfil Muse.
export const MANAGED_DATA_ACCOUNT_POSIX_RESTORE = `if [[ -n "\${ORCA_DATA_ACCOUNT_DATA_HOME:-}" ]]; then
  export XDG_DATA_HOME="\${ORCA_DATA_ACCOUNT_DATA_HOME}"
  export XDG_STATE_HOME="\${ORCA_DATA_ACCOUNT_STATE_HOME}"
  if [[ "\${ORCA_DATA_ACCOUNT_PROVIDER:-}" == opencode ]]; then
    export OPENCODE_AUTH_CONTENT=""
    export OPENCODE_DB="opencode.db"
  fi
fi
if [[ -n "\${ORCA_DATA_ACCOUNT_CONFIG_HOME:-}" ]]; then
  export XDG_CONFIG_HOME="\${ORCA_DATA_ACCOUNT_CONFIG_HOME}"
fi`

export const MANAGED_DATA_ACCOUNT_POWERSHELL_RESTORE = `if ($env:ORCA_DATA_ACCOUNT_DATA_HOME) {
  $env:XDG_DATA_HOME = $env:ORCA_DATA_ACCOUNT_DATA_HOME
  $env:XDG_STATE_HOME = $env:ORCA_DATA_ACCOUNT_STATE_HOME
  if ($env:ORCA_DATA_ACCOUNT_PROVIDER -eq 'opencode') {
    $env:OPENCODE_AUTH_CONTENT = ''
    $env:OPENCODE_DB = 'opencode.db'
  }
}
if ($env:ORCA_DATA_ACCOUNT_CONFIG_HOME) {
  $env:XDG_CONFIG_HOME = $env:ORCA_DATA_ACCOUNT_CONFIG_HOME
}`

export const MANAGED_DATA_ACCOUNT_FISH_RESTORE = `        if set -q ORCA_DATA_ACCOUNT_DATA_HOME; and test -n "$ORCA_DATA_ACCOUNT_DATA_HOME"
            set -gx XDG_DATA_HOME "$ORCA_DATA_ACCOUNT_DATA_HOME"
            set -gx XDG_STATE_HOME "$ORCA_DATA_ACCOUNT_STATE_HOME"
            if test "$ORCA_DATA_ACCOUNT_PROVIDER" = opencode
                set -gx OPENCODE_AUTH_CONTENT ''
                set -gx OPENCODE_DB opencode.db
            end
        end
        if set -q ORCA_DATA_ACCOUNT_CONFIG_HOME; and test -n "$ORCA_DATA_ACCOUNT_CONFIG_HOME"
            set -gx XDG_CONFIG_HOME "$ORCA_DATA_ACCOUNT_CONFIG_HOME"
        end`
