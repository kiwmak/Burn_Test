(function (global) {
  const AQL_VALUES = [
    '0.010', '0.015', '0.025', '0.040', '0.065', '0.10', '0.15', '0.25',
    '0.40', '0.65', '1.0', '1.5', '2.5', '4.0', '6.5', '10.0'
  ];
  const INSPECTION_LEVELS = ['I', 'II', 'III', 'S-1', 'S-2', 'S-3', 'S-4'];
  const CODE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R'];
  const BASE_SAMPLE_SIZE = {
    A: 2, B: 3, C: 5, D: 8, E: 13, F: 20, G: 32, H: 50,
    J: 80, K: 125, L: 200, M: 315, N: 500, P: 800, Q: 1250, R: 2000
  };
  const LOT_CODE_LETTERS = [
    ['A', 'A', 'B', 'A', 'A', 'A', 'A'], ['A', 'B', 'C', 'A', 'A', 'A', 'B'],
    ['B', 'C', 'D', 'A', 'A', 'B', 'C'], ['C', 'D', 'E', 'A', 'B', 'C', 'D'],
    ['C', 'E', 'F', 'B', 'C', 'D', 'E'], ['D', 'F', 'G', 'B', 'C', 'E', 'F'],
    ['E', 'G', 'H', 'B', 'D', 'F', 'G'], ['F', 'H', 'J', 'B', 'E', 'G', 'H'],
    ['G', 'J', 'K', 'C', 'F', 'H', 'J'], ['H', 'K', 'L', 'C', 'G', 'J', 'K'],
    ['J', 'L', 'M', 'C', 'H', 'K', 'L'], ['K', 'M', 'N', 'D', 'J', 'L', 'M'],
    ['L', 'N', 'P', 'D', 'K', 'M', 'N'], ['M', 'P', 'Q', 'D', 'L', 'N', 'P'],
    ['N', 'Q', 'R', 'D', 'M', 'P', 'Q']
  ];
  const PLAN_ROWS = {
    normal: [
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,5/1/2',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,5/1/2',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,8/1/2,5/1/2',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,13/1/2,8/1/2,8/2/3',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,20/1/2,13/1/2,13/2/3,13/3/4',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,32/1/2,20/1/2,20/2/3,20/3/4,20/5/6',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,50/1/2,32/1/2,32/2/3,32/3/4,32/5/6,32/7/8',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,80/1/2,50/1/2,50/2/3,50/3/4,50/5/6,50/7/8,50/10/11',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,125/1/2,80/1/2,80/2/3,80/3/4,80/5/6,80/7/8,80/10/11,80/14/15',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,200/1/2,125/1/2,125/2/3,125/3/4,125/5/6,125/7/8,125/10/11,125/14/15,125/21/22',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,315/1/2,200/1/2,200/2/3,200/3/4,200/5/6,200/7/8,200/10/11,200/14/15,200/21/22,125/21/22',
      '1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,500/1/2,315/1/2,315/2/3,315/3/4,315/5/6,315/7/8,315/10/11,315/14/15,315/21/22,200/21/22,125/21/22',
      '1250/0/1,800/0/1,500/0/1,315/0/1,800/1/2,500/1/2,500/2/3,500/3/4,500/5/6,500/7/8,500/10/11,500/14/15,500/21/22,315/21/22,200/21/22,125/21/22',
      '1250/0/1,800/0/1,500/0/1,1250/1/2,800/1/2,800/2/3,800/3/4,800/5/6,800/7/8,800/10/11,800/14/15,800/21/22,500/21/22,315/21/22,200/21/22,125/21/22',
      '1250/0/1,800/0/1,2000/1/2,1250/1/2,1250/2/3,1250/3/4,1250/5/6,1250/7/8,1250/10/11,1250/14/15,1250/21/22,800/21/22,500/21/22,315/21/22,200/21/22,125/21/22',
      '1250/0/1,800/0/1,2000/1/2,2000/2/3,2000/3/4,2000/5/6,2000/7/8,2000/10/11,2000/14/15,2000/21/22,1250/21/22,800/21/22,500/21/22,315/21/22,200/21/22,125/21/22'
    ],
    tightened: [
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,8/1/2',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,8/1/2',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,13/1/2,8/1/2',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,20/1/2,13/1/2,8/1/2',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,32/1/2,20/1/2,13/1/2,13/2/3',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,50/1/2,32/1/2,20/1/2,20/2/3,20/3/4',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,80/1/2,50/1/2,32/1/2,32/2/3,32/3/4,32/5/6',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,125/1/2,80/1/2,50/1/2,50/2/3,50/3/4,50/5/6,50/8/9',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,200/1/2,125/1/2,80/1/2,80/2/3,80/3/4,80/5/6,80/8/9,80/12/13',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,125/0/1,315/1/2,200/1/2,125/1/2,125/2/3,125/3/4,125/5/6,125/8/9,125/12/13,125/18/19',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,200/0/1,500/1/2,315/1/2,200/1/2,200/2/3,200/3/4,200/5/6,200/8/9,200/12/13,200/18/19,125/18/19',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,315/0/1,800/1/2,500/1/2,315/1/2,315/2/3,315/3/4,315/5/6,315/8/9,315/12/13,315/18/19,200/18/19,125/18/19',
      '2000/0/1,1250/0/1,800/0/1,500/0/1,1250/1/2,800/1/2,500/1/2,500/2/3,500/3/4,500/5/6,500/8/9,500/12/13,500/18/19,315/18/19,200/18/19,125/18/19',
      '2000/0/1,1250/0/1,800/0/1,2000/1/2,1250/1/2,800/1/2,800/2/3,800/3/4,800/5/6,800/8/9,800/12/13,800/18/19,500/18/19,315/18/19,200/18/19,125/18/19',
      '2000/0/1,1250/0/1,3150/1/2,2000/1/2,1250/1/2,1250/2/3,1250/3/4,1250/5/6,1250/8/9,1250/12/13,1250/18/19,800/18/19,500/18/19,315/18/19,200/18/19,125/18/19',
      '2000/0/1,1250/0/1,3150/1/2,2000/1/2,2000/2/3,2000/3/4,2000/5/6,2000/8/9,2000/12/13,2000/18/19,1250/18/19,800/18/19,500/18/19,315/18/19,200/18/19,125/18/19'
    ],
    reduced: [
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,2/0/1,2/0/1,2/0/2',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,2/0/1,2/0/1,2/0/2',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,2/0/1,3/0/2,2/0/2',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,2/0/1,5/0/2,3/0/2,3/1/3',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,3/0/1,8/0/2,5/0/2,5/1/3,5/1/4',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,5/0/1,13/0/2,8/0/2,8/1/3,8/1/4,8/2/5',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,8/0/1,20/0/2,13/0/2,13/1/3,13/1/4,13/2/5,13/3/6',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,13/0/1,32/0/2,20/0/2,20/1/3,20/1/4,20/2/5,20/3/6,20/5/8',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,20/0/1,50/0/2,32/0/2,32/1/3,32/1/4,32/2/5,32/3/6,32/5/8,32/7/10',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,32/0/1,80/0/2,50/0/2,50/1/3,50/1/4,50/2/5,50/3/6,50/5/8,50/7/10,50/10/13',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,50/0/1,125/0/2,80/0/2,80/1/3,80/1/4,80/2/5,80/3/6,80/5/8,80/7/10,80/10/13,50/10/13',
      '500/0/1,315/0/1,200/0/1,125/0/1,80/0/1,200/0/2,125/0/2,125/1/3,125/1/4,125/2/5,125/3/6,125/5/8,125/7/10,125/10/13,80/10/13,50/10/13',
      '500/0/1,315/0/1,200/0/1,125/0/1,315/0/2,200/0/2,200/1/3,200/1/4,200/2/5,200/3/6,200/5/8,200/7/10,200/10/13,125/10/13,80/10/13,50/10/13',
      '500/0/1,315/0/1,200/0/1,500/0/2,315/0/2,315/1/3,315/1/4,315/2/5,315/3/6,315/5/8,315/7/10,315/10/13,200/10/13,125/10/13,80/10/13,50/10/13',
      '500/0/1,315/0/1,800/0/2,500/0/2,500/1/3,500/1/4,500/2/5,500/3/6,500/5/8,500/7/10,500/10/13,315/10/13,200/10/13,125/10/13,80/10/13,50/10/13',
      '500/0/1,315/0/1,800/0/2,800/1/3,800/1/4,800/2/5,800/3/6,800/5/8,800/7/10,800/10/13,500/10/13,315/10/13,200/10/13,125/10/13,80/10/13,50/10/13'
    ]
  };

  function getSamplingPlan({ quantityBand, inspectionLevel, inspectionType, aql }) {
    if (!Number.isInteger(quantityBand) || quantityBand < 0 || quantityBand >= LOT_CODE_LETTERS.length) {
      throw new RangeError('Quantity range is invalid.');
    }
    const levelIndex = INSPECTION_LEVELS.indexOf(inspectionLevel);
    if (levelIndex < 0) throw new RangeError('Inspection level must be I, II, III, S-1, S-2, S-3 or S-4.');
    if (!Object.prototype.hasOwnProperty.call(PLAN_ROWS, inspectionType)) {
      throw new RangeError('Inspection type must be Normal, Reduced or Tightened.');
    }

    const codeLetter = LOT_CODE_LETTERS[quantityBand][levelIndex];
    if (aql === '0') {
      return {
        codeLetter,
        sampleSize: BASE_SAMPLE_SIZE[codeLetter],
        acceptanceNumber: 0,
        rejectionNumber: 1
      };
    }

    const aqlIndex = AQL_VALUES.indexOf(String(aql));
    if (aqlIndex < 0) throw new RangeError('AQL value is not supported.');
    const codeIndex = CODE_LETTERS.indexOf(codeLetter);
    const [sampleSize, acceptanceNumber, rejectionNumber] = PLAN_ROWS[inspectionType][codeIndex]
      .split(',')[aqlIndex].split('/').map(Number);
    if (![sampleSize, acceptanceNumber, rejectionNumber].every(Number.isSafeInteger)) {
      throw new Error('AQL sampling plan data is invalid.');
    }
    return { codeLetter, sampleSize, acceptanceNumber, rejectionNumber };
  }

  function populateAqlSelect(select, selectedValue) {
    AQL_VALUES.forEach(value => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      option.selected = value === selectedValue;
      select.appendChild(option);
    });
  }

  function initialize() {
    const root = document.getElementById('aqlCalculator');
    if (!root || root.dataset.initialized === 'true') return;
    root.dataset.initialized = 'true';

    const majorSelect = document.getElementById('aqlMajor');
    const minorSelect = document.getElementById('aqlMinor');
    populateAqlSelect(majorSelect, '1.5');
    populateAqlSelect(minorSelect, '4.0');

    const numberFormat = new Intl.NumberFormat('vi-VN');
    const render = () => {
      const quantityBand = Number(document.getElementById('aqlLotSize').value);
      const inspectionLevel = document.getElementById('aqlInspectionLevel').value;
      const inspectionType = root.querySelector('input[name="aqlInspectionType"]:checked').value;
      const critical = getSamplingPlan({ quantityBand, inspectionLevel, inspectionType, aql: '0' });
      const major = getSamplingPlan({ quantityBand, inspectionLevel, inspectionType, aql: majorSelect.value });
      const minor = getSamplingPlan({ quantityBand, inspectionLevel, inspectionType, aql: minorSelect.value });

      document.getElementById('aqlCriticalSampleSize').textContent = numberFormat.format(critical.sampleSize);
      document.getElementById('aqlMajorSampleSize').textContent = numberFormat.format(major.sampleSize);
      document.getElementById('aqlMinorSampleSize').textContent = numberFormat.format(minor.sampleSize);
      document.getElementById('aqlCriticalAcceptance').textContent = critical.acceptanceNumber;
      document.getElementById('aqlMajorAcceptance').textContent = major.acceptanceNumber;
      document.getElementById('aqlMinorAcceptance').textContent = minor.acceptanceNumber;
      document.getElementById('aqlPlanStatus').textContent =
        `Code Letter ${critical.codeLetter} · Major: Ac ${major.acceptanceNumber} / Re ${major.rejectionNumber}` +
        ` · Minor: Ac ${minor.acceptanceNumber} / Re ${minor.rejectionNumber}`;
      document.getElementById('aqlPlanStatus').classList.remove('aql-plan-error');
    };

    root.addEventListener('change', render);
    render();
  }

  const api = { AQL_VALUES, getSamplingPlan, initialize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) {
    global.BurnTestAqlCalculator = api;
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
      initialize();
    }
  }
})(typeof window === 'undefined' ? null : window);
