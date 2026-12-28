import test from 'node:test'; import assert from 'node:assert/strict';
import { readLine } from '../collect/links.js';
const M = 'https://www.google.com/maps';
for (const [what, url, want] of [
  ['an official search link', `${M}/search/?api=1&query=Katz%27s+Delicatessen%2C+205+E+Houston+St%2C+New+York`, { kind: 'name', name: "Katz's Delicatessen", address: '205 E Houston St, New York' }],
  ['a search copied from the address bar', `${M}/search/The+High+Line/@40.7479,-74.0047,15z/data=!3m1!4b1?entry=ttu`, { kind: 'name', name: 'The High Line' }],
  ['a search for a point', `${M}/search/?api=1&query=40.6892,-74.0445`, { kind: 'point', lat: 40.6892, lng: -74.0445 }],
  ['a q link', 'https://maps.google.com/?q=Hawa+Mahal+Jaipur', { kind: 'name', name: 'Hawa Mahal Jaipur' }],
  ['a q link on another country site', 'https://www.google.co.in/maps?q=India+Gate,+New+Delhi', { kind: 'name', name: 'India Gate' }],
  ['directions', `${M}/dir/?api=1&origin=Times+Square&destination=Central+Park&travelmode=transit`, { kind: 'name', name: 'Central Park' }],
  ['directions from the address bar', `${M}/dir/Times+Square/Bryant+Park/@40.75,-73.98,16z`, { kind: 'name', name: 'Bryant Park' }],
  ['no https', 'google.com/maps/search/Joe%27s+Pizza', { kind: 'name', name: "Joe's Pizza" }],
  ['a place link still works', `${M}/place/Hammer+Museum/@34.0592,-118.4437,17z/data=!3d34.0592!4d-118.4437`, { kind: 'point', name: 'Hammer Museum' }],
]) test(what, () => { const got = readLine(url); for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, k); assert.ok(got.link); });
test('an address keeps its number and street together', () => assert.equal(readLine(`${M}/search/?api=1&query=350+5th+Ave,+New+York`).name, '350 5th Ave, New York'));
test('short links and a bare map are still explained', () => { assert.equal(readLine('https://maps.app.goo.gl/abc').kind, 'short'); assert.equal(readLine(`${M}/@40.7,-73.9,12z`).kind, 'short'); });
