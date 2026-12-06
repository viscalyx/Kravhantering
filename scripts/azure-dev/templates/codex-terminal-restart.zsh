
# BEGIN managed Azure Codex terminal restart
if [[ -o interactive && ! -v ZSH_EXECUTION_STRING && -n ${GH_TOKEN:-} ]]; then
  (
    emulate -L zsh
    umask 077
    state_dir="${XDG_STATE_HOME:-$HOME/.local/state}/krav"
    marker="$state_dir/codex-gh-token-restart.boot-id"
    boot_id=$(</proc/sys/kernel/random/boot_id) || exit 1
    [[ -n $boot_id ]] || exit 1
    mkdir -p -- "$state_dir" || exit 1
    exec 9>>"$state_dir/codex-gh-token-restart.lock" || exit 1
    # Match Codex 0.174.0's daemon operation lock: 300s shutdown grace + 75s.
    flock -x -w 375 9 || exit 1
    if [[ -r $marker && $(<"$marker") == "$boot_id" ]]; then
      exit 0
    fi

    # A connected client uses this daemon even when its CLI is sitting idle.
    control_socket="${CODEX_HOME:-$HOME/.codex}/app-server-control/app-server-control.sock"
    socket_path=$(realpath -m -- "$control_socket") || exit 1
    clients=$(ss -xHn state established src "unix:$socket_path") || exit 1
    [[ -z $clients ]] || exit 0

    # The daemon must inherit the token, but must not retain the terminal lock.
    export GH_TOKEN
    command codex app-server daemon restart 9>&- || exit 1
    print -r -- "$boot_id" >| "$marker"
  ) >/dev/null 2>&1 || print -ru2 -- 'Codex terminal setup failed. The next terminal will retry.'
fi
# END managed Azure Codex terminal restart
