(function () {
  const el = document.getElementById('chart-data'); if (!el || !window.Chart) return;
  const d = JSON.parse(el.dataset.json), opts = { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } };
  new Chart(document.getElementById('cMonthly'), { type: 'bar', data: { labels: d.months, datasets: [{ label: 'Lost', data: d.lost, backgroundColor: '#635BFF' }, { label: 'Found', data: d.found, backgroundColor: '#35C6D9' }] }, options: opts });
  new Chart(document.getElementById('cCat'), { type: 'bar', data: { labels: d.categories, datasets: [{ label: 'Reports', data: d.categoryCounts, backgroundColor: '#635BFF' }] }, options: { ...opts, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } } });
  new Chart(document.getElementById('cLoc'), { type: 'doughnut', data: { labels: d.locations, datasets: [{ data: d.locationCounts, backgroundColor: ['#101828', '#635BFF', '#35C6D9', '#12B76A', '#F79009', '#F04438'] }] }, options: { responsive: true, plugins: { legend: { position: 'bottom' } } } });
})();
