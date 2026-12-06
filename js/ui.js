import { state, saveData } from './state.js';
import { fmtCurrency, fmtPct, calculateXIRR, getLatestValuation } from './finance.js';

export function renderPortfolioOverview() {
  const fPlat = document.getElementById('filterPlatform').value;
  const fProd = document.getElementById('filterProduct').value;

  const matchingProducts = state.products.filter((p) => {
    if (fPlat && p.platform !== fPlat) return false;
    if (fProd && p.id !== fProd) return false;
    return true;
  });

  const allowedProductIds = new Set(matchingProducts.map((p) => p.id));
  const filteredEntries = state.entries.filter((e) => allowedProductIds.has(e.productId));

  const totalInvested = filteredEntries
    .filter((e) => e.type === 'SUSCRIPCIÓN')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalReturned = filteredEntries
    .filter((e) => e.type === 'REEMBOLSO')
    .reduce((sum, e) => sum + e.amount, 0);

  const netInvested = totalInvested - totalReturned;

  // Últimes valoracions dels productes coincidents
  const productValuations = matchingProducts.map((p) => ({
    product: p,
    ...getLatestValuation(p, state.entries)
  }));

  const totalCurrentVal = productValuations.reduce((sum, item) => sum + item.value, 0);
  const profit = totalCurrentVal + totalReturned - totalInvested;
  const globalXirr = calculateXIRR(filteredEntries, productValuations);

  document.getElementById('globalNetInvested').textContent = fmtCurrency(netInvested);
  document.getElementById('globalCurrentValue').textContent = fmtCurrency(totalCurrentVal);

  const profitEl = document.getElementById('globalProfit');
  profitEl.textContent = fmtCurrency(profit);
  profitEl.className = profit > 0 ? 'pos' : profit < 0 ? 'neg' : '';

  const xirrEl = document.getElementById('globalXirr');
  xirrEl.textContent = fmtPct(globalXirr);
  xirrEl.className = globalXirr > 0 ? 'pos' : globalXirr < 0 ? 'neg' : '';

  // Agrupar per plataforma
  const platformNames = [...new Set(matchingProducts.map((p) => p.platform))].sort();
  const tbody = document.getElementById('platformsSummaryBody');

  if (platformNames.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="empty-msg">No hay plataformas para mostrar.</td></tr>';
    return;
  }

  // Total invertido de tots els productes actius visibles (base per al Peso %)
  const allActiveProdIds = new Set(
    matchingProducts.filter((p) => !p.closed).map((p) => p.id)
  );
  const totalActiveInvested = filteredEntries
    .filter((e) => e.type === 'SUSCRIPCIÓN' && allActiveProdIds.has(e.productId))
    .reduce((sum, e) => sum + e.amount, 0);

  tbody.innerHTML = platformNames
    .map((platform) => {
      const platProducts = matchingProducts.filter((p) => p.platform === platform);
      const platProdIds = new Set(platProducts.map((p) => p.id));
      const activeProdIds = new Set(
        platProducts.filter((p) => !p.closed).map((p) => p.id)
      );
      const pEntries = filteredEntries.filter((e) => platProdIds.has(e.productId));

      const activeCount = activeProdIds.size;
      const totalCount = platProducts.length;

      // Només subscripcions dels productes actius de la plataforma
      const inv = pEntries
        .filter((e) => e.type === 'SUSCRIPCIÓN' && activeProdIds.has(e.productId))
        .reduce((s, e) => s + e.amount, 0);

      const ret = pEntries
        .filter((e) => e.type === 'REEMBOLSO')
        .reduce((s, e) => s + e.amount, 0);

      // Suma només de les últimes valoracions de cada producte de la plataforma
      const platValuations = platProducts.map((p) => getLatestValuation(p, state.entries));
      const curVal = platValuations.reduce((s, v) => s + v.value, 0);

      const platXirr = calculateXIRR(pEntries, platValuations);

      // Peso (%) calculat únicament sobre la columna Invertido
      const weight =
        totalActiveInvested > 0 ? ((inv / totalActiveInvested) * 100).toFixed(1) + '%' : '0%';
      const xirrClass = platXirr > 0 ? 'pos' : platXirr < 0 ? 'neg' : '';

      return `
        <tr class="${activeCount === 0 ? 'row-closed' : ''}">
          <td><strong>${platform}</strong></td>
          <td>${activeCount} / ${totalCount}</td>
          <td class="amount">${fmtCurrency(inv)}</td>
          <td class="amount">${fmtCurrency(ret)}</td>
          <td>${weight}</td>
          <td class="amount">${fmtCurrency(curVal)}</td>
          <td class="amount ${xirrClass}">${fmtPct(platXirr)}</td>
        </tr>
      `;
    })
    .join('');
}

export function populateFilters() {
  const yearSel = document.getElementById('filterYear');
  const platSel = document.getElementById('filterPlatform');
  const prodSel = document.getElementById('filterProduct');

  const [curYear, curPlat, curProd] = [yearSel.value, platSel.value, prodSel.value];

  const years = [...new Set(state.entries.map((e) => e.date.slice(0, 4)))].sort().reverse();
  const platforms = [...new Set(state.products.map((p) => p.platform))].sort();

  yearSel.innerHTML =
    '<option value="">Todos los años</option>' +
    years.map((y) => `<option value="${y}">${y}</option>`).join('');

  platSel.innerHTML =
    '<option value="">Todas las plataformas</option>' +
    platforms.map((p) => `<option value="${p}">${p}</option>`).join('');

  prodSel.innerHTML =
    '<option value="">Todos los productos</option>' +
    state.products.map((p) => `<option value="${p.id}">${p.name} (${p.platform})</option>`).join('');

  yearSel.value = curYear;
  platSel.value = curPlat;
  prodSel.value = curProd;
}

export function renderTable() {
  const fYear = document.getElementById('filterYear').value;
  const fPlat = document.getElementById('filterPlatform').value;
  const fProd = document.getElementById('filterProduct').value;
  const showClosed = document.getElementById('showClosedEntries')?.checked ?? true;

  const filtered = state.entries
    .filter((entry) => {
      const prod = state.products.find((p) => p.id === entry.productId);
      if (!prod) return false;
      if (!showClosed && prod.closed) return false;
      if (fYear && !entry.date.startsWith(fYear)) return false;
      if (fPlat && prod.platform !== fPlat) return false;
      if (fProd && prod.id !== fProd) return false;
      return true;
    })
    .sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return b.id.localeCompare(a.id);
    });

  const tbody = document.getElementById('entriesBody');
  tbody.innerHTML = '';

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="empty-msg">No hay entradas registradas con los filtros actuales.</td></tr>';
    return;
  }

  filtered.forEach((entry) => {
    const prod = state.products.find((p) => p.id === entry.productId);
    const tr = document.createElement('tr');
    if (entry.id === state.selectedEntryId) tr.classList.add('selected');
    if (prod.closed) tr.classList.add('row-closed');

    tr.addEventListener('click', () => selectRow(entry.id));
    tr.addEventListener('dblclick', () => {
      selectRow(entry.id);
      editSelected();
    });

    const badgeClass =
      entry.type === 'SUSCRIPCIÓN' ? 'sub' : entry.type === 'REEMBOLSO' ? 'red' : 'val';
    const closedTag = prod.closed ? '<span class="badge closed-tag">Cerrado</span>' : '';

    tr.innerHTML = `
      <td>${entry.date}</td>
      <td><span class="badge ${badgeClass}">${entry.type}</span></td>
      <td><strong>${prod.name}</strong>${closedTag}</td>
      <td>${prod.platform}</td>
      <td class="amount">${fmtCurrency(entry.amount)}</td>
    `;
    tbody.appendChild(tr);
  });
}

export function selectRow(id) {
  state.selectedEntryId = id;
  document.getElementById('btnEdit').disabled = false;
  document.getElementById('btnDelete').disabled = false;
  renderTable();
}

export function deleteSelected() {
  if (!state.selectedEntryId) return;
  const entry = state.entries.find((e) => e.id === state.selectedEntryId);
  if (!entry) return;

  if (!confirm(`¿Eliminar esta ${entry.type} de ${fmtCurrency(entry.amount)} (${entry.date})?`)) {
    return;
  }

  state.entries = state.entries.filter((e) => e.id !== state.selectedEntryId);

  const remainingForProd = state.entries.filter((e) => e.productId === entry.productId);
  if (remainingForProd.length === 0) {
    state.products = state.products.filter((p) => p.id !== entry.productId);
  }

  state.selectedEntryId = null;
  document.getElementById('btnEdit').disabled = true;
  document.getElementById('btnDelete').disabled = true;

  saveData();
  refreshAll();
}

function populateModalProducts(allowNew = true) {
  const editingEntry =
    state.modalMode === 'edit' && state.selectedEntryId
      ? state.entries.find((e) => e.id === state.selectedEntryId)
      : null;

  const availableProducts = state.products.filter(
    (p) => !p.closed || (editingEntry && p.id === editingEntry.productId)
  );

  const prodSelect = document.getElementById('entryProduct');
  const prevValue = prodSelect.value;

  const newOpt = allowNew ? '<option value="__NEW__">+ Nuevo producto...</option>' : '';
  const emptyOpt =
    !allowNew && availableProducts.length === 0
      ? '<option value="">No hay productos activos disponibles</option>'
      : '';

  prodSelect.innerHTML =
    newOpt +
    emptyOpt +
    availableProducts
      .map((p) => `<option value="${p.id}">${p.name} (${p.platform})</option>`)
      .join('');

  if (prevValue && [...prodSelect.options].some((o) => o.value === prevValue)) {
    prodSelect.value = prevValue;
  } else if (availableProducts.length > 0) {
    prodSelect.value = availableProducts[0].id;
  } else if (allowNew) {
    prodSelect.value = '__NEW__';
  }
}

export function handleTypeChange() {
  const type = document.getElementById('entryType').value;
  const isValuation = type === 'VALORACIÓ';

  populateModalProducts(!isValuation);

  // Si es VALORACIÓ, l'import introduït ja és el valor actual, amaguem l'input manual
  const valInputWrapper = document.getElementById('modalCurrentValue')?.parentElement;
  if (valInputWrapper) {
    valInputWrapper.style.display = isValuation ? 'none' : 'block';
  }

  handleProductChange();
}

export function openModal(mode) {
  state.modalMode = mode;
  document.getElementById('modalTitle').textContent =
    mode === 'create' ? 'Nueva Entrada (F1)' : 'Modificar Entrada (F2)';

  const editingEntry =
    mode === 'edit' && state.selectedEntryId
      ? state.entries.find((e) => e.id === state.selectedEntryId)
      : null;

  if (mode === 'create') {
    document.getElementById('entryForm').reset();
    document.getElementById('entryDate').value = new Date().toISOString().split('T')[0];
    populateModalProducts(true);
    const available = state.products.filter((p) => !p.closed);
    document.getElementById('entryProduct').value =
      available.length > 0 ? available[0].id : '__NEW__';
  } else if (editingEntry) {
    document.getElementById('entryDate').value = editingEntry.date;
    document.getElementById('entryAmount').value = editingEntry.amount;
    document.getElementById('entryType').value = editingEntry.type;
    populateModalProducts(editingEntry.type !== 'VALORACIÓ');
    document.getElementById('entryProduct').value = editingEntry.productId;
  }

  handleTypeChange();
  document.getElementById('modalBackdrop').classList.add('open');
}

export function editSelected() {
  if (!state.selectedEntryId) return;
  openModal('edit');
}

export function closeModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

export function handleProductChange() {
  const val = document.getElementById('entryProduct').value;
  const newBox = document.getElementById('newProductBox');
  const statsBox = document.getElementById('productStats');
  const nameInput = document.getElementById('newProdName');
  const platInput = document.getElementById('newProdPlatform');

  if (!val) {
    newBox.classList.remove('visible');
    statsBox.classList.remove('visible');
    nameInput.required = false;
    platInput.required = false;
    return;
  }

  if (val === '__NEW__') {
    newBox.classList.add('visible');
    statsBox.classList.remove('visible');
    nameInput.required = true;
    platInput.required = true;
  } else {
    newBox.classList.remove('visible');
    nameInput.required = false;
    platInput.required = false;
    const prod = state.products.find((p) => p.id === val);
    const isClosed = Boolean(prod?.closed);
    const latestVal = prod ? getLatestValuation(prod, state.entries).value : 0;

    const valInput = document.getElementById('modalCurrentValue');
    valInput.value = isClosed ? 0 : latestVal;
    valInput.disabled = isClosed;

    document.getElementById('modalProductClosed').checked = isClosed;

    updateProductStats(val);
    statsBox.classList.add('visible');
  }
}

export function updateProductStats(productId) {
  const prod = state.products.find((p) => p.id === productId);
  if (!prod) return;

  const type = document.getElementById('entryType').value;
  const isClosed = document.getElementById('modalProductClosed').checked;

  let currentVal = 0;
  let valDate = new Date().toISOString().split('T')[0];

  if (!isClosed) {
    if (type === 'VALORACIÓ') {
      currentVal = parseFloat(document.getElementById('entryAmount').value) || 0;
      valDate = document.getElementById('entryDate').value || valDate;
    } else {
      currentVal = parseFloat(document.getElementById('modalCurrentValue').value) || 0;
      valDate = getLatestValuation(prod, state.entries).date || valDate;
    }
  }

  const prodEntries = state.entries
    .filter((e) => e.productId === productId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const invested = prodEntries
    .filter((e) => e.type === 'SUSCRIPCIÓN')
    .reduce((sum, e) => sum + e.amount, 0);

  const returned = prodEntries
    .filter((e) => e.type === 'REEMBOLSO')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalGlobalInvested = state.entries.reduce(
    (sum, e) =>
      sum + (e.type === 'SUSCRIPCIÓN' ? e.amount : e.type === 'REEMBOLSO' ? -e.amount : 0),
    0
  );
  const netProduct = Math.max(0, invested - returned);
  const pct = totalGlobalInvested > 0 ? ((netProduct / totalGlobalInvested) * 100).toFixed(1) : 0;
  const xirr = calculateXIRR(prodEntries, [{ value: currentVal, date: valDate }]);

  document.getElementById('statPct').textContent = `${pct}%`;
  document.getElementById('statInvested').textContent = fmtCurrency(invested);
  document.getElementById('statReturned').textContent = fmtCurrency(returned);
  document.getElementById('statOpenDate').textContent =
    prodEntries.length > 0 ? prodEntries[0].date : 'Sin movimientos';

  const statXirrEl = document.getElementById('statXirr');
  statXirrEl.textContent = fmtPct(xirr);
  statXirrEl.className = xirr > 0 ? 'pos' : xirr < 0 ? 'neg' : '';

  const histBody = document.getElementById('productHistoryBody');
  histBody.innerHTML =
    prodEntries.length === 0
      ? '<tr><td colspan="3" class="empty-msg">Aún no hay entradas</td></tr>'
      : prodEntries
          .map(
            (e) => `
        <tr>
          <td>${e.date}</td>
          <td>${e.type}</td>
          <td>${fmtCurrency(e.amount)}</td>
        </tr>
      `
          )
          .join('');
}

export function saveEntry(e) {
  e.preventDefault();
  const date = document.getElementById('entryDate').value;
  const amount = parseFloat(document.getElementById('entryAmount').value);
  const type = document.getElementById('entryType').value;
  let productId = document.getElementById('entryProduct').value;

  if (!productId) return;

  if (productId === '__NEW__') {
    if (type === 'VALORACIÓ') return;
    const name = document.getElementById('newProdName').value.trim();
    const platform = document.getElementById('newProdPlatform').value.trim();
    const newProd = {
      id: 'prod_' + Date.now(),
      name,
      platform,
      currentValue: 0,
      closed: false
    };
    state.products.push(newProd);
    productId = newProd.id;
  }

  if (state.modalMode === 'create') {
    state.entries.push({ id: 'ent_' + Date.now(), date, amount, type, productId });
  } else {
    const idx = state.entries.findIndex((item) => item.id === state.selectedEntryId);
    if (idx !== -1) {
      state.entries[idx] = { ...state.entries[idx], date, amount, type, productId };
    }
  }

  const prod = state.products.find((p) => p.id === productId);
  if (prod) {
    prod.closed = document.getElementById('modalProductClosed').checked;
    if (prod.closed) {
      prod.currentValue = 0;
    } else if (type === 'VALORACIÓ') {
      prod.currentValue = getLatestValuation(prod, state.entries).value;
    } else {
      const manualVal = parseFloat(document.getElementById('modalCurrentValue').value) || 0;
      const hasValuations = state.entries.some(
        (ent) => ent.productId === prod.id && ent.type === 'VALORACIÓ'
      );
      if (!hasValuations) {
        prod.currentValue = manualVal;
      } else {
        prod.currentValue = getLatestValuation(prod, state.entries).value;
      }
    }
  }

  saveData();
  refreshAll();
  closeModal();
}

export function refreshAll() {
  renderPortfolioOverview();
  populateFilters();
  renderTable();
}
