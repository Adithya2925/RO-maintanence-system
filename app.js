// State
let customers = [];
let currentEditId = null;
let sortState = { key: 'serviceDueDate', dir: 'asc' };

// Elements
const form = document.getElementById('customer-form');
const formTitle = document.getElementById('form-title');
const inputId = document.getElementById('customer-id');
const inputName = document.getElementById('name');
const inputPhoneNumber = document.getElementById('phoneNumber');
const inputAddress = document.getElementById('address');
const inputPlace = document.getElementById('place');
const inputMachineCode = document.getElementById('machineCode');
const inputModel = document.getElementById('modelInstalled');
const inputInstallationDate = document.getElementById('installationDate');
const inputDesc = document.getElementById('serviceDescription');
const inputVisitType = document.getElementById('visitType');
const inputAmountCharged = document.getElementById('amountCharged');
const inputPartsReplaced = document.getElementById('partsReplaced');
const inputTdsInput = document.getElementById('tdsInput');
const inputTdsOutput = document.getElementById('tdsOutput');
const inputDue = document.getElementById('serviceDueDate');
const inputLast = document.getElementById('lastServiceDate');
const inputWarranty = document.getElementById('warrantyPeriod');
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
function addMonths(base, months){ const d = new Date(base); d.setMonth(d.getMonth() + months); return d; }
function addYears(base, years){ const d = new Date(base); d.setFullYear(d.getFullYear() + years); return d; }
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
function hasActiveFilters(){
    const place = filterPlace.value.trim();
    const nameQuery = filterName.value.trim().toLowerCase();
    const dueMode = filterDue.value;
    const from = filterFrom.value;
    const to = filterTo.value;
    
    // Check if any filter is active
    if (place !== '') return true;
    if (nameQuery !== '') return true;
    if (dueMode !== 'all') {
        // For custom range, check if dates are actually set
        if (dueMode === 'custom') {
            if (from !== '' || to !== '') return true;
        } else {
            return true;
        }
    }
    
    return false;
}

function render(){
    // Populate place filter from data
    populatePlaces();

    // Only show customers if filters are active
    if (!hasActiveFilters()){
        tbody.innerHTML = '<tr><td colspan="16" style="text-align:center;padding:40px;color:var(--muted)">Please apply filters to view customers</td></tr>';
        resultCount.textContent = '0 customers - Apply filters to view';
        return;
    }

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

function formatVisitType(type){
    const types = {
        'I': 'Installation',
        'C': 'Complaint',
        'MS': 'Mandatory Service',
        'CS': 'Contract Service'
    };
    return type ? (types[type] || type) : '';
}

function formatCurrency(amount){
    if (amount === null || amount === undefined || amount === '') return '';
    return `₹${parseFloat(amount).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
}

function formatTds(input, output){
    if ((input === null || input === undefined || input === '') && 
        (output === null || output === undefined || output === '')) return '';
    const inVal = input !== null && input !== undefined && input !== '' ? parseFloat(input).toFixed(2) : '-';
    const outVal = output !== null && output !== undefined && output !== '' ? parseFloat(output).toFixed(2) : '-';
    return `${inVal} / ${outVal}`;
}

function renderTable(list){
    tbody.innerHTML = '';
    const frag = document.createDocumentFragment();
    list.forEach(c => {
        const tpl = rowTemplate.content.cloneNode(true);
        tpl.querySelector('.col-name').textContent = c.name || '';
        tpl.querySelector('.col-phoneNumber').textContent = c.phoneNumber || '';
        tpl.querySelector('.col-address').textContent = c.address || '';
        tpl.querySelector('.col-place').textContent = c.place || '';
        tpl.querySelector('.col-machineCode').textContent = c.machineCode || '';
        tpl.querySelector('.col-model').textContent = c.modelInstalled || '';
        tpl.querySelector('.col-installationDate').textContent = c.installationDate || '';
        tpl.querySelector('.col-visitType').textContent = formatVisitType(c.visitType) || '';
        tpl.querySelector('.col-amount').textContent = formatCurrency(c.amountCharged) || '';
        tpl.querySelector('.col-parts').textContent = c.partsReplaced || '';
        tpl.querySelector('.col-tds').textContent = formatTds(c.tdsInput, c.tdsOutput) || '';
        tpl.querySelector('.col-desc').textContent = c.serviceDescription || '';
        tpl.querySelector('.col-last').textContent = c.lastServiceDate || '';
        const dueCell = tpl.querySelector('.col-due');
        dueCell.innerHTML = `${escapeHtml(c.serviceDueDate || '')} ${dueBadge(c.serviceDueDate)}`.trim();
        const warrantyCell = tpl.querySelector('.col-warranty');
        warrantyCell.textContent = calculateWarrantyPeriod(c.lastServiceDate) || '';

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

    // Auto-calculate due date if not set
    if (!payload.serviceDueDate && payload.lastServiceDate) {
        payload.serviceDueDate = calculateDueDate(payload.lastServiceDate);
    }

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
    if (document.getElementById('page-history').classList.contains('active')){
        renderHistory();
    }
}

function collectForm(){
    return {
        name: inputName.value.trim(),
        phoneNumber: inputPhoneNumber.value.trim(),
        address: inputAddress.value.trim(),
        place: inputPlace.value.trim(),
        machineCode: inputMachineCode.value.trim(),
        modelInstalled: inputModel.value.trim(),
        installationDate: inputInstallationDate.value ? formatDate(inputInstallationDate.value) : '',
        serviceDescription: inputDesc.value.trim(),
        visitType: inputVisitType.value,
        amountCharged: inputAmountCharged.value ? parseFloat(inputAmountCharged.value) : null,
        partsReplaced: inputPartsReplaced.value.trim(),
        tdsInput: inputTdsInput.value ? parseFloat(inputTdsInput.value) : null,
        tdsOutput: inputTdsOutput.value ? parseFloat(inputTdsOutput.value) : null,
        lastServiceDate: inputLast.value ? formatDate(inputLast.value) : '',
        serviceDueDate: inputDue.value ? formatDate(inputDue.value) : ''
    };
}

function validate(data){
    if (!data.name) return 'Customer name is required';
    if (!data.place) return 'Place is required';
    if (!data.lastServiceDate) return 'Last service date is required';
    return '';
}

function calculateDueDate(lastServiceDateStr){
    if (!lastServiceDateStr) return '';
    const lastDate = parseDate(lastServiceDateStr);
    if (!lastDate) return '';
    const dueDate = addMonths(lastDate, 4);
    return formatDate(dueDate);
}

function calculateWarrantyPeriod(installationDateStr){
    if (!installationDateStr) return '';
    const lastDate = parseDate(installationDateStr);
    if (!lastDate) return '';
    const warrantyEnd = addYears(lastDate, 1);
    const todayDate = today();
    if (warrantyEnd < todayDate) {
        return `Expired (${formatDate(warrantyEnd)})`;
    }
    return `Until ${formatDate(warrantyEnd)}`;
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
    inputPhoneNumber.value = c.phoneNumber || '';
    inputAddress.value = c.address || '';
    inputPlace.value = c.place || '';
    inputMachineCode.value = c.machineCode || '';
    inputModel.value = c.modelInstalled || '';
    inputInstallationDate.value = c.installationDate || '';
    inputDesc.value = c.serviceDescription || '';
    inputVisitType.value = c.visitType || '';
    inputAmountCharged.value = c.amountCharged || '';
    inputPartsReplaced.value = c.partsReplaced || '';
    inputTdsInput.value = c.tdsInput || '';
    inputTdsOutput.value = c.tdsOutput || '';
    inputLast.value = c.lastServiceDate || '';
    inputDue.value = c.serviceDueDate || '';
    updateCalculatedFields();
    inputName.focus();
}

function endEdit(){
    currentEditId = null;
    formTitle.textContent = 'Add Customer';
    saveBtn.textContent = 'Save';
    cancelEditBtn.classList.add('hidden');
    inputId.value = '';
}

function clearForm(){ 
    form.reset(); 
    inputDue.value = '';
    inputWarranty.value = '';
}

function updateCalculatedFields() {
    const lastServiceDate = inputLast.value;
    const installationDate = inputInstallationDate.value;

    // Calculate due date and warranty period
    const serviceDueDate = calculateDueDate(lastServiceDate);
    const warrantyPeriod = calculateWarrantyPeriod(installationDate);

    // Update Service Due Date field
    if (serviceDueDate) {
        inputDue.value = serviceDueDate;
    } else {
        inputDue.value = "Invalid or missing date";
    }

    // Update Warranty Period field
    if (warrantyPeriod) {
        inputWarranty.value = warrantyPeriod;
    } else {
        inputWarranty.value = "Cannot calculate warranty";
    }
}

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
    if (document.getElementById('page-history').classList.contains('active')){
        renderHistory();
    }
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

// Navigation
function showPage(pageId){
    document.querySelectorAll('.page').forEach(page => page.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    
    const targetPage = document.getElementById(`page-${pageId}`);
    const targetBtn = document.querySelector(`[data-page="${pageId}"]`);
    
    if (targetPage) targetPage.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');
    
    if (pageId === 'view' || pageId === 'history'){
        render();
        if (pageId === 'history') renderHistory();
    }
}

// History rendering
let historyList, historySearch, historyItemTemplate;

function renderHistory(){
    if (!historyList) historyList = document.getElementById('history-list');
    
    if (!historyItemTemplate) historyItemTemplate = document.getElementById('history-item-template');
    
    if (!historyList) return;
    
    const searchQuery = historySearch ? historySearch.value.trim().toLowerCase() : '';
    let filtered = customers;
    
    
    
    historyList.innerHTML = '';
    
    if (filtered.length === 0){
        historyList.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted)">No customers found</div>';
        return;
    }
    
    const frag = document.createDocumentFragment();
    filtered.forEach(c => {
        const tpl = historyItemTemplate.content.cloneNode(true);
        tpl.querySelector('.history-name').textContent = c.name || 'N/A';
        tpl.querySelector('.history-contact').textContent = c.phoneNumber ? `Phone: ${c.phoneNumber}` : 'No phone';
        tpl.querySelector('.history-place').textContent = c.place || 'N/A';
        tpl.querySelector('.history-machine').textContent = c.machineCode || 'N/A';
        tpl.querySelector('.history-model').textContent = c.modelInstalled || 'N/A';
        tpl.querySelector('.history-last-service').textContent = c.lastServiceDate || 'N/A';
        tpl.querySelector('.history-next-due').textContent = c.serviceDueDate || 'N/A';
        tpl.querySelector('.history-visit-type').textContent = formatVisitType(c.visitType) || 'N/A';
        tpl.querySelector('.history-amount').textContent = formatCurrency(c.amountCharged) || 'N/A';
        
        frag.appendChild(tpl);
    });
    
    historyList.appendChild(frag);
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
    customers = loadCustomers();
    
    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const page = btn.getAttribute('data-page');
            showPage(page);
        });
    });
    
    // Initialize to home page
    showPage('home');
    
    form.addEventListener('submit', handleSubmit);
    resetBtn.addEventListener('click', () => { clearForm(); endEdit(); });
    cancelEditBtn.addEventListener('click', () => { clearForm(); endEdit(); });

    filterPlace.addEventListener('change', render);
    filterDue.addEventListener('change', onDueFilterChange);
    filterFrom.addEventListener('change', render);
    filterTo.addEventListener('change', render);
    filterName.addEventListener('input', render);
    if (table && table.querySelector('thead')){
        table.querySelector('thead').addEventListener('click', onHeaderClick);
    }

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

    if (historySearch){
        historySearch.addEventListener('input', renderHistory);
    }

    inputLast.addEventListener('change', updateCalculatedFields);
    inputLast.addEventListener('input', updateCalculatedFields);

    render();
});

// CSV export
function toCsv(rows){
    const headers = [
        'Name','Phone Number','Address','Place','Machine Code','Model Installed','Installation Date','Visit Type','Amount Charged','Parts Replaced','TDS Input (PPM)','TDS Output (PPM)','Service Description','Last Service Date','Next Service Due','Warranty Period','Overdue'
    ];
    const lines = [headers.join(',')];
    rows.forEach(r => {
        const record = [
            r.name || '',
            r.phoneNumber || '',
            r.address || '',
            r.place || '',
            r.machineCode || '',
            r.modelInstalled || '',
            r.installationDate || '',
            formatVisitType(r.visitType) || '',
            r.amountCharged !== null && r.amountCharged !== undefined ? r.amountCharged : '',
            r.partsReplaced || '',
            r.tdsInput !== null && r.tdsInput !== undefined ? r.tdsInput : '',
            r.tdsOutput !== null && r.tdsOutput !== undefined ? r.tdsOutput : '',
            r.serviceDescription || '',
            r.lastServiceDate || '',
            r.serviceDueDate || '',
            calculateWarrantyPeriod(r.installationDate) || '',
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
