#!/bin/sh
# Refresh a GéoDataMine snapshot without replacing a working file on failure.
set -eu
if [ "$#" -ne 1 ]; then
  echo "Usage: $0 /absolute/provider-directory/restaurants.gpkg" >&2
  exit 2
fi
case "$1" in /*) ;; *) echo "Supply an absolute destination path." >&2; exit 2;; esac
destination=$1
if [ -d "$destination" ]; then echo "The destination must be a file path." >&2; exit 2; fi
tmpdir=$(mktemp -d "$(dirname "$destination")/.meal-refresh.XXXXXX")
trap 'rm -rf "$tmpdir"' EXIT
trap 'exit 1' HUP INT TERM
curl --fail --silent --show-error --proto '=https' --max-time 150 --max-filesize 67108864 \
  https://geodatamine.fr/dump/restaurant_geopackage.zip -o "$tmpdir/snapshot.zip"
# Extract only this known member and bound its expanded size (512-byte POSIX blocks).
(ulimit -f 262144; unzip -p "$tmpdir/snapshot.zip" data.gpkg > "$tmpdir/next.gpkg")
project=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
(cd "$project" && node --input-type=module - "$tmpdir/next.gpkg" <<'JS'
import {DatabaseSync} from 'node:sqlite';
import {mealSnapshotReady} from './server/restaurant-geopackage.mjs';
if (!mealSnapshotReady(process.argv[2], Date.now())) {
  console.error('The downloaded France meal dataset failed validation. The previous file is intact.');
  process.exit(1);
}
const db = new DatabaseSync(process.argv[2], {readOnly:true, allowExtension:false});
try {
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
  const integrity = db.prepare('PRAGMA quick_check(1)').get();
  const example = db.prepare("SELECT p.osm_id FROM rtree_sql_statement_geom AS b CROSS JOIN sql_statement AS p ON p.fid=b.id WHERE p.type='restaurant' AND trim(p.name)<>'' LIMIT 1").get();
  if (integrity.quick_check !== 'ok' || !example) throw Error('Unusable restaurant index or damaged GeoPackage');
} finally {
  db.close();
}
JS
)
chmod 0644 "$tmpdir/next.gpkg"
mv -f "$tmpdir/next.gpkg" "$destination"
echo "Updated $destination"
