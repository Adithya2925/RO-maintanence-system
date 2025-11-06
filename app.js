// State
let customers = [];
let currentEditId = null;
let sortState = { key: 'serviceDueDate', dir: 'asc' };

// Elements
const form = document.getElementById('customer-form');
const formTitle = document.getElementById('form-title');
const inputId = document.getElementById('customer-id');
const inputName = document.getElementById('name');
const inputAddress = document.getElementById('address');
const inputPlace = document.getElementById('place');
const inputModel = document.getElementById('modelInstalled');
const inputDesc = document.getElementById('serviceDescription');
const inputDue = document.getElementById('serviceDueDate');
const inputLast = document.getElementById('lastServiceDate');
const saveBtn = document.getElementById('save-btn');
const resetBtn = document.getElementById('reset-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

const filterPlace = document.getElementById('filter-place');
const filterDue = document.getElementById('filter-due');
const filterName = document.getElementById('filter-name');
const customRangeWrap = document.getElementById('custom-range');
const filterFrom = document.getElementById('filter-from');
const filterTo = document.getElementById('filter-to');

const table = document.getElementById('customers-table');
const tbody = document.getElementById('customers-tbody');
const rowTemplate = document.getElementById('row-template');
const resultCount = document.getElementById('result-count');
const downloadCsvBtn = document.getElementById('download-csv');
const downloadPdfBtn = document.getElementById('download-pdf');

const modal = document.getElementById('modal');
const confirmDeleteBtn = document.getElementById('confirm-delete');
const cancelDeleteBtn = document.getElementById('cancel-delete');

// Storage helpers
const STORAGE_KEY = 'ro_customers_v1';
function loadCustomers(){
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if(!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
    } catch(e){
        console.error('Failed to load customers', e);
        return [];
    }
}
function saveCustomers(list){
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
    catch(e){ console.error('Failed to save customers', e); }
}

// Utils
function uuid(){
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random()*16|0, v = c === 'x' ? r : (r&0x3|0x8);
        return v.toString(16);
    });
}
function parseDate(value){ return value ? new Date(value + 'T00:00:00') : null; }
function formatDate(value){
    if(!value) return '';
    const d = new Date(value);
    if(Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth()+1).padStart(2,'0');
    const day = String(d.getDate()).padStart(2,'0');
    return `${y}-${m}-${day}`;
}
function today(){ const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(base, days){ const d = new Date(base); d.setDate(d.getDate()+days); return d; }
function compareAsc(a,b){ return a<b?-1:a>b?1:0; }

function isOverdue(dueStr){
    const d = parseDate(dueStr);
    if(!d) return false;
    return d < today();
}
function dueBadge(dueStr){
    if(!dueStr) return '';
    const d = parseDate(dueStr);
    if(!d) return '';
    const t = today();
    const delta = Math.ceil((d - t)/86400000);
    if (d < t) return `<span class="badge overdue">Overdue</span>`;
    if (delta <= 7) return `<span class="badge due-soon">Due in ${delta}d</span>`;
    return `<span class="badge ok">OK</span>`;
}

// Rendering
function render(){
    // Populate place filter from data
    populatePlaces();

    const filtered = applyFilters(customers);
    const sorted = applySorting(filtered);
    renderTable(sorted);
    resultCount.textContent = `${sorted.length} ${sorted.length === 1 ? 'customer' : 'customers'}`;
}

function populatePlaces(){
    const seen = new Set();
    customers.forEach(c => { if (c.place) seen.add(c.place); });
    const current = filterPlace.value;
    filterPlace.innerHTML = '<option value="">All</option>' + Array.from(seen).sort().map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
    if (Array.from(seen).includes(current)) filterPlace.value = current; // retain selection if still present
}

function applyFilters(list){
    const place = filterPlace.value.trim();
    const nameQuery = filterName.value.trim().toLowerCase();
    const dueMode = filterDue.value;
    const from = parseDate(filterFrom.value);
    const to = parseDate(filterTo.value);
    const startOfToday = today();

    return list.filter(c => {
        if (place && c.place !== place) return false;
        if (nameQuery && !c.name.toLowerCase().includes(nameQuery)) return false;

        if (dueMode === 'all') return true;
        const due = parseDate(c.serviceDueDate);
        if (!due) return false;

        if (dueMode === 'today') return formatDate(due) === formatDate(startOfToday);
        if (dueMode === '7') return due >= startOfToday && due <= addDays(startOfToday,7);
        if (dueMode === '30') return due >= startOfToday && due <= addDays(startOfToday,30);
        if (dueMode === 'overdue') return due < startOfToday;
        if (dueMode === 'custom'){
            if (from && due < from) return false;
            if (to && due > to) return false;
            return true;
        }
        return true;
    });
}

function applySorting(list){
    const { key, dir } = sortState;
    const mul = dir === 'asc' ? 1 : -1;
    const copy = [...list];
    copy.sort((a,b) => {
        let va = a[key] ?? '';
        let vb = b[key] ?? '';
        if (key.toLowerCase().includes('date')){
            va = va ? new Date(va) : new Date(8640000000000000);
            vb = vb ? new Date(vb) : new Date(8640000000000000);
            return compareAsc(va, vb) * mul;
        }
        return compareAsc(String(va).toLowerCase(), String(vb).toLowerCase()) * mul;
    });
    return copy;
}

function renderTable(list){
    tbody.innerHTML = '';
    const frag = document.createDocumentFragment();
    list.forEach(c => {
        const tpl = rowTemplate.content.cloneNode(true);
        tpl.querySelector('.col-name').textContent = c.name || '';
        tpl.querySelector('.col-address').textContent = c.address || '';
        tpl.querySelector('.col-place').textContent = c.place || '';
        tpl.querySelector('.col-model').textContent = c.modelInstalled || '';
        tpl.querySelector('.col-desc').textContent = c.serviceDescription || '';
        const dueCell = tpl.querySelector('.col-due');
        dueCell.innerHTML = `${escapeHtml(c.serviceDueDate || '')} ${dueBadge(c.serviceDueDate)}`.trim();
        tpl.querySelector('.col-last').textContent = c.lastServiceDate || '';

        const row = tpl.querySelector('tr');
        row.dataset.id = c.id;
        const editBtn = tpl.querySelector('[data-action="edit"]');
        const delBtn = tpl.querySelector('[data-action="delete"]');
        editBtn.addEventListener('click', () => startEdit(c.id));
        delBtn.addEventListener('click', () => openDelete(c.id));

        frag.appendChild(tpl);
    });
    tbody.appendChild(frag);
}

// CRUD
function handleSubmit(e){
    e.preventDefault();
    const payload = collectForm();
    const error = validate(payload);
    if (error){ alert(error); return; }

    if (currentEditId){
        const idx = customers.findIndex(c => c.id === currentEditId);
        if (idx !== -1){ customers[idx] = { ...customers[idx], ...payload, id: currentEditId }; }
        endEdit();
    } else {
        customers.push({ ...payload, id: uuid() });
    }
    saveCustomers(customers);
    clearForm();
    render();
}

function collectForm(){
    return {
        name: inputName.value.trim(),
        address: inputAddress.value.trim(),
        place: inputPlace.value.trim(),
        modelInstalled: inputModel.value.trim(),
        serviceDescription: inputDesc.value.trim(),
        serviceDueDate: inputDue.value ? formatDate(inputDue.value) : '',
        lastServiceDate: inputLast.value ? formatDate(inputLast.value) : ''
    };
}

function validate(data){
    if (!data.name) return 'Customer name is required';
    if (!data.place) return 'Place is required';
    if (!data.serviceDueDate) return 'Next service due date is required';
    if (data.lastServiceDate && data.serviceDueDate){
        const last = parseDate(data.lastServiceDate);
        const due = parseDate(data.serviceDueDate);
        if (last && due && last > due) return 'Last service date cannot be after next due date';
    }
    return '';
}

function startEdit(id){
    const c = customers.find(x => x.id === id);
    if (!c) return;
    currentEditId = id;
    formTitle.textContent = 'Edit Customer';
    saveBtn.textContent = 'Update';
    cancelEditBtn.classList.remove('hidden');

    inputId.value = id;
    inputName.value = c.name || '';
    inputAddress.value = c.address || '';
    inputPlace.value = c.place || '';
    inputModel.value = c.modelInstalled || '';
    inputDesc.value = c.serviceDescription || '';
    inputDue.value = c.serviceDueDate || '';
    inputLast.value = c.lastServiceDate || '';
    inputName.focus();
}

function endEdit(){
    currentEditId = null;
    formTitle.textContent = 'Add Customer';
    saveBtn.textContent = 'Save';
    cancelEditBtn.classList.add('hidden');
    inputId.value = '';
}

function clearForm(){ form.reset(); }

// Delete flow
let pendingDeleteId = null;
function openDelete(id){ pendingDeleteId = id; modal.classList.remove('hidden'); }
function closeDelete(){ pendingDeleteId = null; modal.classList.add('hidden'); }
function confirmDelete(){
    if (!pendingDeleteId) return;
    customers = customers.filter(c => c.id !== pendingDeleteId);
    saveCustomers(customers);
    closeDelete();
    render();
}

// Filters / Sorting events
function onDueFilterChange(){
    const mode = filterDue.value;
    if (mode === 'custom') customRangeWrap.classList.remove('hidden');
    else customRangeWrap.classList.add('hidden');
    render();
}

function onHeaderClick(e){
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.getAttribute('data-sort');
    if (sortState.key === key){ sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc'; }
    else { sortState.key = key; sortState.dir = 'asc'; }
    render();
}

// Escape helper for text injection
function escapeHtml(s){
    return String(s).replace(/[&<>"]|'/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[ch]));
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
    customers = loadCustomers();
    form.addEventListener('submit', handleSubmit);
    resetBtn.addEventListener('click', () => { clearForm(); endEdit(); });
    cancelEditBtn.addEventListener('click', () => { clearForm(); endEdit(); });

    filterPlace.addEventListener('change', render);
    filterDue.addEventListener('change', onDueFilterChange);
    filterFrom.addEventListener('change', render);
    filterTo.addEventListener('change', render);
    filterName.addEventListener('input', render);
    table.querySelector('thead').addEventListener('click', onHeaderClick);

    confirmDeleteBtn.addEventListener('click', confirmDelete);
    cancelDeleteBtn.addEventListener('click', closeDelete);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeDelete(); });

    if (downloadCsvBtn){
        downloadCsvBtn.addEventListener('click', () => {
            const filtered = applySorting(applyFilters(customers));
            const csv = toCsv(filtered);
            triggerDownload(csv, `customers_${formatDate(new Date())}.csv`);
        });
    }

    if (downloadPdfBtn){
        downloadPdfBtn.addEventListener('click', async () => {
            const filtered = applySorting(applyFilters(customers));
            await exportPdf(filtered);
        });
    }

    render();
});

// CSV export
function toCsv(rows){
    const headers = [
        'Name','Address','Place','Model Installed','Service Description','Next Service Due','Last Service Date','Overdue'
    ];
    const lines = [headers.join(',')];
    rows.forEach(r => {
        const record = [
            r.name || '',
            r.address || '',
            r.place || '',
            r.modelInstalled || '',
            r.serviceDescription || '',
            r.serviceDueDate || '',
            r.lastServiceDate || '',
            isOverdue(r.serviceDueDate) ? 'Yes' : 'No'
        ].map(csvEscape);
        lines.push(record.join(','));
    });
    const bom = '\uFEFF'; // for Excel UTF-8
    return bom + lines.join('\n');
}

function csvEscape(value){
    const s = String(value ?? '');
    if (/[",\n]/.test(s)){
        return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
}

function triggerDownload(textContent, filename){
    const blob = new Blob([textContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

async function exportPdf(rows){
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF || !('autoTable' in (window.jspdf || {}))){
        alert('PDF library failed to load. Please check your internet connection.');
        return;
    }
    const doc = new jsPDF('l', 'pt', 'a4');
    const title = 'RO Customers';
    const subtitle = `Generated: ${new Date().toLocaleString()}`;
    doc.setFontSize(16);
    doc.text(title, 40, 32);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(subtitle, 40, 48);

    const head = [[
        'Name','Address','Place','Model Installed','Service Description','Next Service Due','Last Service Date','Overdue'
    ]];
    const body = rows.map(r => [
        r.name || '',
        r.address || '',
        r.place || '',
        r.modelInstalled || '',
        r.serviceDescription || '',
        r.serviceDueDate || '',
        r.lastServiceDate || '',
        isOverdue(r.serviceDueDate) ? 'Yes' : 'No'
    ]);

    doc.autoTable({
        head,
        body,
        startY: 64,
        styles: { fontSize: 9, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [59,130,246], textColor: 255 },
        columnStyles: {
            0: { cellWidth: 120 },
            1: { cellWidth: 180 },
            2: { cellWidth: 80 },
            3: { cellWidth: 110 },
            4: { cellWidth: 180 },
            5: { cellWidth: 100 },
            6: { cellWidth: 100 },
            7: { cellWidth: 70 }
        },
        didDrawPage: (data) => {
            const pageSize = doc.internal.pageSize;
            const pageWidth = pageSize.getWidth();
            const pageHeight = pageSize.getHeight();
            doc.setFontSize(8);
            doc.setTextColor(140);
            doc.text(`Page ${doc.internal.getNumberOfPages()}`, pageWidth - 80, pageHeight - 16);
        }
    });

    doc.save(`customers_${formatDate(new Date())}.pdf`);
}


