
# BEGIN managed Azure Codex terminal restart
# Workaround for viscalyx/Kravhantering#1294. Codex can start before SSH
# forwards GH_TOKEN, and VS Code can change the agent socket on reconnect.
if [[ -o interactive && ! -v ZSH_EXECUTION_STRING &&
      ( -n ${GH_TOKEN:-} || -S ${SSH_AUTH_SOCK:-} ) ]]; then
  (
    emulate -L zsh
    umask 077
    state_dir="${XDG_STATE_HOME:-$HOME/.local/state}/krav"
    marker="$state_dir/codex-gh-token-restart.boot-id"
    boot_id=$(</proc/sys/kernel/random/boot_id) || exit 1
    [[ -n $boot_id ]] || exit 1
    mkdir -p -- "$state_dir" || exit 1
    [[ -O $state_dir && ! -L $state_dir ]] && chmod 700 -- "$state_dir" || exit 1
    exec 9>>"$state_dir/codex-gh-token-restart.lock" || exit 1
    # Match Codex 0.174.0's daemon operation lock: 300s shutdown grace + 75s.
    flock -x -w 375 9 || exit 1
    # Give the daemon a fixed socket name. Only interactive terminals choose
    # the target, and an overlapping SSH connection keeps the working agent.
    agent_link="$state_dir/codex-ssh-agent.sock"
    agent_responds() {
      SSH_AUTH_SOCK="$1" timeout 2 ssh-add -l >/dev/null 2>&1
      # OpenSSH returns 1 when the agent has no keys, 2 on connection failure.
      (( $? <= 1 ))
    }
    forwarded=${SSH_AUTH_SOCK:-}
    if [[ $forwarded == /* && -S $forwarded && -O $forwarded &&
          ! $forwarded -ef $agent_link ]]; then
      if { [[ ! -S $agent_link ]] || ! agent_responds "$agent_link"; } &&
          agent_responds "$forwarded"; then
        [[ ! -e $agent_link || -L $agent_link ]] || exit 1
        ln -sfnT -- "$forwarded" "$agent_link" || exit 1
      fi
    fi

    completed=''
    [[ ! -r $marker ]] || completed=$(<"$marker")
    generation="$boot_id"
    bootstrap_id_file="${CODEX_HOME:-$HOME/.codex}/krav-azure-bootstrap-id"
    # Setup can replace the daemon in the same boot. Older units have no ID file.
    if [[ -e $bootstrap_id_file ]]; then
      bootstrap_id=$(<"$bootstrap_id_file") || exit 1
      [[ -n $bootstrap_id ]] || exit 1
      generation+=" $bootstrap_id"
    fi
    desired="$generation agent-path"
    if [[ -n ${GH_TOKEN:-} ]]; then
      desired+=" gh-token"
    elif [[ ! -S $agent_link || $completed == "$generation" ]]; then
      # An older, boot-ID-only marker records a daemon that already has GH_TOKEN.
      exit 0
    fi
    if [[ $completed == "$desired" || $completed == "$generation agent-path gh-token" ]]; then
      exit 0
    fi

    # A connected client uses this daemon even when its CLI is sitting idle.
    control_socket="${CODEX_HOME:-$HOME/.codex}/app-server-control/app-server-control.sock"
    socket_path=$(realpath -m -- "$control_socket") || exit 1
    clients=$(ss -xHn state established src "unix:$socket_path") || exit 1
    [[ -z $clients ]] || exit 0

    # The daemon must inherit the token, but must not retain the terminal lock.
    export SSH_AUTH_SOCK="$agent_link"
    export GH_TOKEN
    command codex app-server daemon restart 9>&- || exit 1
    print -r -- "$desired" >| "$marker"
  ) >/dev/null 2>&1 || print -ru2 -- 'Codex terminal setup failed. The next terminal will retry.'
fi
# END managed Azure Codex terminal restart
