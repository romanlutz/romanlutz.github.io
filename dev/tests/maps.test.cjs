const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const d3 = require('../theme/globe/d3.v7.min.js');
const atlas = require('../theme/globe/atlas.json');

test('atlas provides individually selectable countries and subdivisions', () => {
  for (const [country, minimum] of [['USA', 51], ['CAN', 13], ['DEU', 16], ['IND', 36], ['MEX', 32]]) {
    const states = atlas.states.features.filter(feature => feature.properties.country === country);
    assert.ok(states.length >= minimum, `${country} subdivisions are missing`);
    assert.equal(new Set(states.map(feature => feature.properties.id)).size, states.length);
    assert.ok(states.every(feature => feature.properties.name && feature.geometry));
  }
  assert.equal(new Set(atlas.countries.features.map(feature => feature.properties.id)).size,
    atlas.countries.features.length);
  for (const id of ['USA', 'DEU', 'IND', 'ABW', 'CUW', 'SMR', 'VAT']) {
    assert.ok(atlas.countries.features.some(feature => feature.properties.id === id), id);
  }
});

test('atlas boundaries use the winding expected by the orthographic projection', () => {
  for (const feature of [...atlas.countries.features, ...atlas.states.features]) {
    assert.ok(d3.geoArea(feature) < 2 * Math.PI, feature.properties.name);
    assert.ok(d3.geoCentroid(feature).every(Number.isFinite), feature.properties.name);
  }
});

test('all configured visited places exist in the atlas', () => {
  const yaml = fs.readFileSync(path.join(__dirname, '../_data/maps.yml'), 'utf8');
  const sections = yaml.split(/^- id: /m).slice(1);
  const states = new Set(atlas.states.features.map(f => f.properties.id));
  const countries = new Set(atlas.countries.features.map(f => f.properties.id));
  for (const section of sections) {
    const scope = section.match(/scope: (\w+)/)[1];
    for (const [, code] of section.matchAll(/- name: ([\w-]+)/g)) {
      const id = scope === 'usa' ? 'US-' + code : code;
      assert.ok((scope === 'world' ? countries : states).has(id), id);
    }
  }
});
