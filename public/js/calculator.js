'use strict';
(() => {
  const form = document.querySelector('#calculator-form'); if (!form) return;
  const result = document.querySelector('#calc-result');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const number = id => Number(document.querySelector(`#${id}`).value);
    const length = number('wall-length'), height = number('wall-height');
    const deductions = number('deductions'), coats = number('coats');
    const coverage = number('coverage'), wastage = number('wastage'), price = number('price');
    const values = [length, height, deductions, coats, coverage, wastage, price];
    if (values.some(value => !Number.isFinite(value) || value < 0) || length <= 0 || height <= 0 || coverage <= 0 || deductions >= length * height || coats < 1 || wastage > 50) {
      result.textContent = 'Enter valid positive measurements. Door/window area must be smaller than the gross wall area; wastage must be 0–50%.'; return;
    }
    const grossArea = length * height;
    const netArea = grossArea - deductions;
    const totalCoverageArea = netArea * coats;
    const litresBeforeWastage = totalCoverageArea / coverage;
    const litres = litresBeforeWastage * (1 + wastage / 100);
    const cost = litres * price;
    result.textContent = `Gross wall area: ${grossArea.toFixed(1)} sq.ft · Net paint area: ${netArea.toFixed(1)} sq.ft · Coats: ${coats} · Estimated paint: ${litres.toFixed(2)} L (includes ${wastage}% wastage) · Estimated paint cost: ${CMH.money(cost)}.`;
  });
})();
