#!/usr/bin/env sh

# abort on errors
set -e

# build
npm run docs:build

# build the frozen snapshots (`snapshot/*` tags) into sub-folders, e.g. /2026.1/
sh ./build-snapshots.sh

# navigate into the build output directory
cd docs/.vitepress/dist

# if you are deploying to a custom domain
echo 'pendel.co.za' > CNAME

git init
git add -A
git commit -m 'deploy'

git push -f https://github.com/shuttle/pendel master:gh-pages

cd -