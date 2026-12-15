set -euo pipefail

ref=refs/heads/profile-art
export GIT_INDEX_FILE="$RUNNER_TEMP/profile-art.index"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
remote=$(git ls-remote --heads origin "$ref")
parents=()
if [[ -n "$remote" ]]; then
  git fetch --no-tags --depth=1 origin "$ref"
  previous=$(git rev-parse FETCH_HEAD)
  git read-tree "$previous"
  parents=(-p "$previous")
else
  git read-tree --empty
fi

for image in shanghai.gif ai.gif agents.gif software.gif devices.gif creative.gif infra.gif; do
  id=$(git hash-object -w -- "$RUNNER_TEMP/rendered/$image")
  git update-index --add --cacheinfo "100644,$id,$image"
done
tree=$(git write-tree)
if [[ -n "$remote" && "$tree" == "$(git rev-parse "$previous^{tree}")" ]]; then
  echo 'Scene is unchanged.'
  exit 0
fi
commit=$(git commit-tree "$tree" "${parents[@]}" -m 'Refresh the Shanghai scene')
git push origin "$commit:$ref"
