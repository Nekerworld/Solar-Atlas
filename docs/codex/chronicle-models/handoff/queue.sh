#!/bin/bash
# queue.sh [동시 개수=3] [이름…] : 이름을 주면 그 항목만 실행한다.
# handoff/queue.txt 를 위에서부터 Codex로 실행한다(Git Bash).
# 끝난 항목은 out/<이름>.done 이 생겨 다시 실행하지 않는다. STOP 파일이 있으면 새 작업을 시작하지 않는다.
H="$(cd "$(dirname "$0")" && pwd)"; R="$(cd "$H/../../../.." && pwd)"; O="${CODEX_OUT:-$HOME/.solar-atlas-codex}"; mkdir -p "$O"
win() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
one() {
  local n=$1; shift; local img=(); for f in "$@"; do img+=("--image=$(win "$H/photos/$f")"); done
  codex exec -c approval_policy='"never"' -s workspace-write -C "$(win "$R")" -m gpt-6.2-sol -c model_reasoning_effort='"medium"' \
    --json -o "$(win "$O/$n.md")" "${img[@]}" - < "$H/prompts/$n.md" > "$O/$n.jsonl" 2> "$O/$n.err"
  local code=$?
  if [ $code -eq 0 ] && [ ! -f "$H/../STOP" ]; then touch "$O/$n.done"; fi
  echo "$(date +%T) $n 종료 코드 $code"
}
while read -r -a L; do
  L=("${L[@]//$'\r'/}"); [ -z "${L[0]}" ] && continue; [ -f "$O/${L[0]}.done" ] && continue
  [ $# -gt 1 ] && [[ " ${*:2} " != *" ${L[0]} "* ]] && continue
  while [ "$(jobs -rp | wc -l)" -ge "${1:-3}" ]; do sleep 3; done
  [ -f "$H/../STOP" ] && { echo "STOP 때문에 ${L[0]}부터 시작하지 않음"; break; }
  echo "$(date +%T) 시작 ${L[0]}"; one "${L[@]}" < /dev/null &
  sleep 5
done < "$H/queue.txt"
wait; echo "대기열 끝. 보고는 $O"
