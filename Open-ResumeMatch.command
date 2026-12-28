#!/bin/zsh -f
# Double-click in Finder to start the local edition at the same browser address.
cd -- "${0:A:h}" || exit 1
unsetopt BG_NICE
url=http://127.0.0.1:4174/
resume_match_ready() {
  /usr/bin/curl -q --noproxy '*' -fs --max-time 2 "$url" |
    /usr/bin/grep -Fq '<meta name="resumematch-local" content="python">'
}
show_resume_match() {
  print "ResumeMatch is ready at $url"
  if [[ "$1" != --no-open ]]; then
    /usr/bin/open "$url" || print "Open the address above in your browser."
  fi
}
if resume_match_ready; then
  show_resume_match "$1"
  exit 0
fi
if [[ ! -s index.html || ! -s pdf-reader.json ]]; then
  print -u2 'The local app needs to be built. Run npm ci and then npm run build in the project folder.'
  exit 1
fi
# Finder may use a different PATH from the development shell.
runtime=
for candidate in "$PWD/.venv/bin/python3" /Library/Frameworks/Python.framework/Versions/Current/bin/python3 \
    "${commands[python3]}" /opt/homebrew/bin/python3 /usr/local/bin/python3; do
  if [[ -x "$candidate" && "$candidate" != /usr/bin/python3 ]] &&
      "$candidate" -c 'import uvicorn, fastapi' 2>/dev/null; then
    runtime="$candidate"
    break
  fi
done
if [[ -z "$runtime" ]]; then
  print -u2 'Python support is missing. See README.md for the offline download or Python setup.'
  exit 1
fi

print 'Starting ResumeMatch on this Mac…'
"$runtime" -m uvicorn backend.app:app --host 127.0.0.1 --port 4174 --no-access-log &
server_pid=$!
trap 'exit 0' INT TERM HUP
trap 'kill -TERM "$server_pid" 2>/dev/null || true' EXIT
for attempt in {1..60}; do
  kill -0 "$server_pid" 2>/dev/null || break
  if resume_match_ready; then
    show_resume_match "$1"
    print 'Keep this window open while you use ResumeMatch. Press Control-C to stop.'
    wait "$server_pid"
    result=$?
    trap - EXIT
    exit "$result"
  fi
  sleep 0.25
done
print -u2 'ResumeMatch could not start on port 4174. See README.md for the offline download.'
exit 1
