# Three.js

`three.min.js` is a local browser bundle of Three.js r180, distributed under the [MIT license](three.LICENSE). The import list is in [three-entry.js](three-entry.js). To reproduce the bundle from the repository root with npm, build in a temporary directory.

```sh
tmp=$(mktemp -d)
cp vendor/three-entry.js "$tmp/lib.js"
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund three@0.180.0 esbuild@0.25.11
"$tmp/node_modules/.bin/esbuild" "$tmp/lib.js" --bundle --minify --format=iife --global-name=THREE --outfile=vendor/three.min.js --banner:js='/*! Three.js r180 | MIT | see three.LICENSE */'
```
