const test = require('node:test');
const assert = require('node:assert/strict');
const { getSamplingPlan } = require('../public/aql-calculator');

test('matches the Normal Level II example in the guide screenshot', () => {
  const critical = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'II',
    inspectionType: 'normal',
    aql: '0'
  });
  const major = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'II',
    inspectionType: 'normal',
    aql: '1.5'
  });
  const minor = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'II',
    inspectionType: 'normal',
    aql: '4.0'
  });

  assert.deepEqual(critical, {
    codeLetter: 'M',
    sampleSize: 315,
    acceptanceNumber: 0,
    rejectionNumber: 1
  });
  assert.equal(major.sampleSize, 315);
  assert.equal(major.acceptanceNumber, 10);
  assert.equal(minor.sampleSize, 315);
  assert.equal(minor.acceptanceNumber, 21);
});

test('applies the selected inspection type and inspection level', () => {
  const reduced = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'II',
    inspectionType: 'reduced',
    aql: '1.5'
  });
  const levelI = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'I',
    inspectionType: 'normal',
    aql: '1.5'
  });
  const levelIII = getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'III',
    inspectionType: 'normal',
    aql: '1.5'
  });

  assert.equal(reduced.sampleSize, 125);
  assert.equal(reduced.acceptanceNumber, 5);
  assert.equal(levelI.codeLetter, 'K');
  assert.equal(levelIII.codeLetter, 'N');
});

test('supports the four special inspection levels', () => {
  const expectedCodeLetters = ['D', 'J', 'L', 'M'];
  ['S-1', 'S-2', 'S-3', 'S-4'].forEach((inspectionLevel, index) => {
    const plan = getSamplingPlan({
      quantityBand: 11,
      inspectionLevel,
      inspectionType: 'normal',
      aql: '0'
    });

    assert.equal(plan.codeLetter, expectedCodeLetters[index]);
  });
});

test('rejects invalid inspection inputs rather than returning a fallback plan', () => {
  assert.throws(() => getSamplingPlan({
    quantityBand: 99,
    inspectionLevel: 'II',
    inspectionType: 'normal',
    aql: '1.5'
  }), RangeError);
  assert.throws(() => getSamplingPlan({
    quantityBand: 11,
    inspectionLevel: 'II',
    inspectionType: 'normal',
    aql: '1.25'
  }), RangeError);
});
