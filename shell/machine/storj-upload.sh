#!/bin/sh
# Copy a staged release (release.mjs's folder: each object under the 64 hex of its BLAKE3 label) into the owner's Storj
# bucket, the first place machine/sources.json names. An object the bucket already holds is not sent again: its name
# is its label, so the same name is the same bytes. Keys come from $HOME/.storj.env (STORJ_KEY, STORJ_SECRET,
# STORJ_ENDPOINT, STORJ_BUCKET) and are never printed; BUCKET overrides the file's bucket.
#   sh machine/storj-upload.sh <folder>
set -eu
folder="$1"
env_file="$HOME/.storj.env"
key=$(sed -n 's/^STORJ_KEY=//p' "$env_file" | tr -d '\r')
secret=$(sed -n 's/^STORJ_SECRET=//p' "$env_file" | tr -d '\r')
endpoint=$(sed -n 's/^STORJ_ENDPOINT=//p' "$env_file" | tr -d '\r' | sed 's:/*$::')
bucket=${BUCKET:-$(sed -n 's/^STORJ_BUCKET=//p' "$env_file" | tr -d '\r')}
s3() { printf 'user = "%s:%s"\n' "$key" "$secret" | curl --silent --show-error --config - --aws-sigv4 "aws:amz:us-east-1:s3" -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" "$@"; }
sent=0; held=0; n=0
for f in "$folder"/*; do
  name=$(basename "$f")
  case "$name" in *[!0-9a-f]*) echo "skipped $name: not a label's hex"; continue ;; esac
  [ ${#name} -eq 64 ] || { echo "skipped $name: not a label's hex"; continue; }
  n=$((n + 1))
  code=$(s3 --max-time 60 --head -o /dev/null -w '%{http_code}' "$endpoint/$bucket/$name" || true)
  if [ "$code" = "200" ]; then held=$((held + 1)); continue; fi
  done_=""
  # Each object up to five times, 15 minutes each, until Storj answers 200.
  for try in 1 2 3 4 5; do
    code=$(s3 --max-time 900 -X PUT --upload-file "$f" -o /dev/null -w '%{http_code}' "$endpoint/$bucket/$name" || true)
    [ "$code" = "200" ] && { done_=1; break; }
    echo "$name: try $try failed ($code)"; sleep 5
  done
  [ -n "$done_" ] || { echo "$name failed five times"; exit 1; }
  sent=$((sent + 1))
  [ $((sent % 50)) -eq 0 ] && echo "$sent sent, $held already held, of $n so far"
done
echo "$n objects: $sent sent, $held already held"
