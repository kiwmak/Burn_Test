const test = require('node:test');
const assert = require('node:assert/strict');
const { buildBurnTestReportWorkbook } = require('../lib/burnTestTemplateReportXlsx');

test('builds page 2 with logs 53 through 104 in the matching template rows', async () => {
  const workbook = await buildBurnTestReportWorkbook({
    Id: 1,
    Product_Code: 'PAGE-2-TEST',
    logs: [
      { time_label: '52', sample_no: 1, wick_status: 'page 1' },
      { time_label: '53', sample_no: 1, wick_status: 'page 2 start' },
      { time_label: '104', sample_no: 1, wick_status: 'page 2 end' }
    ],
    photos: [{ file_path: 'unused-photo.jpg' }]
  }, { page: 2, includePhotos: false });
  const sheet = workbook.worksheets[0];

  assert.equal(sheet.getCell('B18').value, 53);
  assert.equal(sheet.getCell('C18').value, 'page 2 start');
  assert.equal(sheet.getCell('B69').value, 104);
  assert.equal(sheet.getCell('C69').value, 'page 2 end');
  assert.equal(sheet.getCell('C19').value, null);
});
