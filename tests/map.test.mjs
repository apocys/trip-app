import test from 'node:test';
import assert from 'node:assert/strict';
import { project, unproject, validCoordinates, fitCoordinates, visibleTiles, tileUrl } from '../public/map.mjs';

test('coordinate validation rejects malformed locations and Mercator clamps poles', () => {
  for (const point of [[181, 0], [0, 91], [NaN, 0], ['2', 48], [], null]) assert.equal(validCoordinates(point), false);
  assert.equal(validCoordinates([2.35, 48.85]), true);
  assert.throws(() => project([181, 0]), RangeError);
  assert.ok(project([0, 90]).every(Number.isFinite));
  assert.ok(project([0, -90])[1] <= 1.000000001);
});

test('projection roundtrips exact locations and wraps world copies', () => {
  for (const point of [[2.3522, 48.8566], [3.8772, 43.6119], [-170, -42]]) {
    const result = unproject(project(point));
    assert.ok(Math.abs(result[0] - point[0]) < 1e-8);
    assert.ok(Math.abs(result[1] - point[1]) < 1e-8);
  }
  assert.deepEqual(unproject([1.5, .5]), [0, 0]);
});

test('fit keeps Paris and Montpellier visible and crosses the antimeridian locally', () => {
  const points = [[2.3522, 48.8566], [3.8772, 43.6119]];
  const width = 720, height = 390;
  const fit = fitCoordinates(points, width, height);
  for (const point of points.map(project)) {
    const scale = 256 * 2 ** fit.zoom;
    assert.ok(Math.abs(point[0] - fit.center[0]) * scale <= width / 2 - 40);
    assert.ok(Math.abs(point[1] - fit.center[1]) * scale <= height / 2 - 40);
  }
  assert.ok(fitCoordinates([[179, 0], [-179, 1]], 720, 390).zoom > 5);
  assert.equal(fitCoordinates([[2, 48]], 720, 390).zoom, 13);
});

test('tile requests remain viewport bounded and always use valid matrix coordinates', () => {
  for (const size of [[320, 320], [1440, 390], [4000, 3000]]) {
    for (const center of [[.51, .34], [-.01, -.02], [1.01, .99]]) {
      const tiles = visibleTiles(center, 6, ...size);
      assert.ok(tiles.length <= 25);
      assert.ok(tiles.every(tile => tile.x >= 0 && tile.y >= 0 && tile.x < 64 && tile.y < 64));
    }
  }
  const url = new URL(tileUrl({ zoom: 6, x: 32, y: 22 }));
  assert.equal(url.origin, 'https://data.geopf.fr');
  assert.equal(url.searchParams.get('TILEMATRIXSET'), 'PM_0_19');
  assert.equal(url.searchParams.get('LAYER'), 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2');
});
