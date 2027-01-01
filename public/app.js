const nav = document.getElementById('nav-tabs');
const tableBody = document.getElementById('table-body');
const tableHead = document.getElementById('table-head');
const addBtn = document.getElementById('add-btn');
const modal = document.getElementById('add-modal');
const fieldsContainer = document.getElementById('modal-fields');
const cancelModalBtn = document.getElementById('cancel-modal');
const addForm = document.getElementById('add-form');
const searchInput = document.getElementById('search-input');
const filtersList = document.getElementById('filters-list');
const columnsList = document.getElementById('columns-list');
const contextMenu = document.getElementById('context-menu');
const ctxEditBtn = document.getElementById('ctx-edit');
const ctxDeleteBtn = document.getElementById('ctx-delete');

let activeTab = null;
let currentKeys = [];
let currentData = [];
let visibleKeys = [];
let activeFilters = {};
let editingId = null;
let selectedRowId = null;

const column_labels = {
	rent_date: 'дата',
	rented_guns: 'приводи',
	bbs_used: 'використано шарів',
	breakdowns: 'поломки',
	losses: 'втрати',

	gun_pid: 'код привода',
	model: 'модель',
	status: 'статус',
	last_to: 'останнє ТО',
	notes: 'примітки',

	type: 'тип',
	producer: 'виробник',

	client_number: 'номер клієнта',
	gun_model: 'модель привода',
	issue: 'несправність',

	motor: 'мотор',
	spring: 'пружина',
	piston: 'поршень',
	piston_head: 'голова поршня',
	nozzle: 'нозл',
	hopup_rubber: 'резинка хопа',
	bushing: 'втулки',
	mosfet: 'ключ'
};

function getLabel(key)
{
	return column_labels[key] ?? key;
}

const select_options =
{
	guns:
	{
		status: ['ready', 'broken']
	},
	repairs:
	{
		status: ['done', 'not_done']
	},
	details:
	{
		type:
		[
				'motor',
				'spring',
				'piston',
				'piston-head',
				'nozzle',
				'hop-up_rubber',
				'bushing',
				'mosfet',
		]
	}
};
const value_labels =
{
	ready: 'справний',
	broken: 'несправний',

	done: 'завершено',
	not_done: 'не завершено',

	motor: 'мотор',
	spring: 'пружина',
	piston: 'поршень',
	'piston-head': 'ГП',
	nozzle: 'нозл',
	'hop-up_rubber': 'резинка хопа',
	bushing: 'втулки',
	mosfet: 'ключ'
};

function getValueLabel(val)
{
	return value_labels[val] ?? val;
}

async function loadData(tabname)
{
	const response = await fetch(`/api/${tabname}`);
	return await response.json();
}

async function showData(data)
{
	if(data.length === 0)
	{
		tableHead.innerHTML = ('');
		tableBody.innerHTML = ('<tr><td>no data available</td></tr>');
		return;
	}

	const keys = Object.keys(data[0]).slice(1);
	currentKeys = keys;
	let headhtml = '<tr>';
	for(let key of visibleKeys)
	{
		headhtml += `<th>${getLabel(key)}</th>`;
	}
	headhtml += '</tr>';
	tableHead.innerHTML = headhtml;

	let bodyhtml = '';
	for(let row of data)
	{
		const rowId = Object.values(row)[0];
		bodyhtml += `<tr data-id="${rowId}">`;
		for(let key of visibleKeys)
		{
			if(key === 'rent_date' || key === 'last_to')
			{
				bodyhtml += `<td>${formatOutputDate(row[key]) ?? ''}</td>`;
			}
			else if(key === 'status' || key === 'type')
			{
				bodyhtml += `<td>${getValueLabel(row[key]) ?? ''}</td>`;
			}
			else
			{
				bodyhtml += `<td>${row[key] ?? ''}</td>`;
			}
		}
		bodyhtml += '</tr>';
	}
	tableBody.innerHTML = bodyhtml;
}

function formatOutputDate(val)
{
	const s = String(val || '');
	if(s.length != 8) return val;
	return `${s.slice(6,8)}.${s.slice(4,6)}.${s.slice(0,4)}`;
}

function formatInputDate(val)
{
  if (!val) return null;
 	return Number(val.replaceAll('-', ''));
}

function formatDateForInput(val)
{
	const s = String(val || '');
	if(s.length !== 8) return '';
	return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}
function buildColumnsMenu(keys)
{
	visibleKeys = [...keys];
	let html = '';
	for(let key of keys)
	{
		html += `
			<label style="display: flex; flex-direction: row; align-items: center; gap: 8px; font-weight: normal; cursor: pointer;">
			<input type="checkbox" value="${key}" checked style="width: auto; margin: 0;">
			${getLabel(key)}
			</label>
			`;
	}
	columnsList.innerHTML = html;
}

function buildFiltersMenu(data, keys)
{
	activeFilters = {};
	if(!data || data.length === 0)
	{
		filtersList.innerHTML = ''
		return;
	}
	let html = '';
	for(let key of keys)
	{
		let rawValues;
		if(key === "rented_guns")
		{
			rawValues = data.flatMap(row =>
				row[key] ? String(row[key]).split(', ') : []
			);
		}
		else
		{
			rawValues = data.map(row => row[key]).filter(val => val !== null || val !== '');
		}
		const uniqueValues = [... new Set(rawValues)];
		if(uniqueValues.length >= 2 && uniqueValues.length <= 12)
		{
			html += `
				<details style="margin-bottom: 6px;">
					<summary style="cursor: pointer; font-weight: bold;">${getLabel(key)}</summary>
					<div class="dropdown-body">
						${uniqueValues.map(val => `
							<label style="display: flex; flex-direction: row; align-items: center; gap: 8px; font-weight: normal; cursor: pointer;">
								<input type="checkbox" data-filter-key="${key}" value="${val}" style="width: auto; margin: 0;">
								${(key === 'status' || key === 'type') ? getValueLabel(val) : val}
							</label>
						`).join('')}
					</div>
				</details>
			`;
		}
	}
	filtersList.innerHTML = html || '<span style="color: #666;">Немає категорій для фільтрації</span>';
}

function render()
{
	if(!activeTab) return;
	const query = searchInput.value.trim().toLowerCase();
	const filtered = currentData.filter(row =>
	{
		for(let [key, selectedValues] of Object.entries(activeFilters))
		{
			if(selectedValues.length === 0) continue;
			if(key === "rented_guns")
			{
				const rowGuns = row[key] ? String(row[key]).split(', ') : [];
				const hasMatch = selectedValues.some(val => rowGuns.includes(val));
				if (!hasMatch) return false;
			}
			else
			{
				if (!selectedValues.includes(String(row[key] ?? '')))
				{
					return false;
				}
			}
		}
		if(query !== '')
		{
			const matchesSearch = currentKeys.some(key =>
			{
				let rawVal = row[key];
				if(key === 'rent_date' || key === 'last_to')
				{
					rawVal = formatOutputDate(rawVal);
				}
				else if(key === 'status' || key === 'type')
				{
					rawVal = getValueLabel(rawVal);
				}
				return String(rawVal ?? '').toLowerCase().includes(query);
			});
			if(!matchesSearch) return false;
		}
		return true;
	});
	showData(filtered);
}

async function openFormModal(rowData = null)
{
	if(!activeTab) return;
	const modalTitle = document.getElementById('modal-title');
	if (modalTitle)
	{
		modalTitle.textContent = rowData ? 'Редагувати запис' : 'Додати запис';
	}
	let html = '';
	if(activeTab === 'guns' || activeTab === 'details' || activeTab === 'repairs')
	{
		const requiredFields = {
			guns: ['gun_pid', 'status', 'last_to'],
			details: ['type'],
			repairs: ['client_number', 'status']
		};
		for(let key of currentKeys)
		{
			let val = rowData ? (rowData[key] ?? '') : '';
			const isRequired = requiredFields[activeTab].includes(key);
			const mark = isRequired ? '*': '';
			const reqAttr = isRequired ? 'required' : '';
			const options = select_options[activeTab]?.[key];
			if(options)
			{
				const opts = [...options];
				if(val && !opts.includes(val))
				{
					opts.push(val);
				}
				html += `
					<label>
						${getLabel(key)}${mark}
						<select name="${key}" ${reqAttr}>
							<option value="">Оберіть значення</option>
							${opts.map(opt => `
								<option value="${opt}" ${val === opt ? 'selected' : ''}>${getValueLabel(opt)}</option>
							`).join('')}
						</select>
					</label>
				`;
			}
			else
			{
				let inputType = 'text';
				if(key === 'last_to')
				{
					inputType = 'date';
					val = val ? formatDateForInput(val) : '';
				}
				html += `
					<label>
						${getLabel(key)}${mark}
						<input type="${inputType}" name="${key}" value ="${val}" ${reqAttr}>
					</label>
				`;
			}
		}
	}
	else if (activeTab === 'guns-configuration')
	{
		const labels = await loadData('config-options');
		html += `
			<label>
				<select name="gun_id" required ${rowData ? 'disabled' : ''}>
		`;
		if(rowData)
		{
			html += `<option value="${rowData.gun_id}" selected>${rowData.gun_pid}</option>`;
		}
		else
		{
			html += `<option value="">Обрати привід</option>`;
			for (let gun of labels.guns)
			{
				html += `<option value="${gun.gun_id}">${gun.gun_pid}</option>`;
			}
		}
		html += `</select></label>`;
		const slots = {
			motor: 'motor',
			spring: 'spring',
			piston: 'piston',
			piston_head: 'piston-head',
			nozzle: 'nozzle',
			hopup_rubber: 'hop-up_rubber',
			bushing: 'bushing',
			mosfet: 'mosfet'
		};
		for (let [colName, detailType] of Object.entries(slots))
		{
			html += `
				<label>
				${getLabel(colName)}
				<select name="${colName}">
					<option value="">Не вказано</option>
			`;
			for (let d of labels.details)
			{
				if (d.type === detailType)
				{
					const fullName = `${d.producer ?? ''} ${d.model ?? ''}`.trim();
					const isSelected = rowData && (
						rowData[colName] === fullName || (colName === 'mosfet' && rowData[colName] === '+')
					);
					html += `<option value="${d.detail_id}" ${isSelected ? 'selected' : ''}>${fullName}</option>`;
				}
			}
			html += `</select></label>`;
		}
	}
	else if(activeTab === 'rent')
	{
		const guns = await loadData('guns');
    const currentRented = rowData && rowData.rented_guns
    	? String(rowData.rented_guns).split(', ')
    	: [];
    let gunsDropdown = `
    	<label>
    		rented_guns*
    		<details ${rowData ? 'open' : ''}>
    			<summary>Оберіть приводи</summary>
    			<div class="dropdown-body">
    	`;
    for (let gun of guns)
    {
    	const isChecked = currentRented.includes(gun.gun_pid);
    	if (gun.status !== 'ready' && !isChecked) continue;
    	gunsDropdown += `
    		<label style="display: flex; flex-direction: row; align-items: center; gap: 8px; font-weight: normal; cursor: pointer;">
					<input type="checkbox" name="gun_ids" value="${gun.gun_id}" ${isChecked ? 'checked' : ''} style="width: auto; margin: 0;">
					${gun.gun_pid} (${gun.model})
				</label>
			`;
		}
		gunsDropdown += `
					</div>
				</details>
			</label>
		`;
		const dateVal = rowData && rowData.rent_date ? formatDateForInput(rowData.rent_date) : '';
		const bbsVal = rowData ? (rowData.bbs_used ?? '') : '';
		const breakVal = rowData ? (rowData.breakdowns ?? '') : '';
		const lossVal = rowData ? (rowData.losses ?? '') : '';
		html += `
			<label>${getLabel('rent_date')}*<input type="date" name="rent_date" value="${dateVal}" required></label>
			${gunsDropdown}
			<label>${getLabel('bbs_used')}*<input type="number" min="0" name="bbs_used" value="${bbsVal}"></label>
			<label>${getLabel('breakdowns')}<input type="text" name="breakdowns" value="${breakVal}"></label>
			<label>${getLabel('losses')}<input type="text" name="losses" value="${lossVal}"></label>
		`;
	}
	fieldsContainer.innerHTML = html;
	modal.showModal();
}

nav.addEventListener('click', async (event) =>
{
	const tab = event.target.dataset.tab;
	if(!tab) return;
	activeTab = tab;
	searchInput.value = '';
	currentData =	await loadData(tab);
	const keys = currentData.length > 0 ? Object.keys(currentData[0]).slice(1) : [];
	buildColumnsMenu(keys);
	buildFiltersMenu(currentData, keys);
	showData(currentData);
});

addBtn.addEventListener('click', async () =>
{
	editingId = null;
	await openFormModal();
});

cancelModalBtn.addEventListener('click', () =>
{
	modal.close();
});

addForm.addEventListener('submit', async (event) =>
{
	const url = editingId ? `/api/${activeTab}/${editingId}` : `/api/${activeTab}`;
	const method = editingId ? 'PUT' : 'POST';
	event.preventDefault();
	const formData = new FormData(addForm);
	const payload = Object.fromEntries(formData.entries());
	if(activeTab === 'rent')
	{
		payload.gun_ids = formData.getAll('gun_ids');
		if(payload.gun_ids.length === 0)
		{
			alert('не обрано жодного привода');
			return;
		}
	}
	for(let key in payload)
	{
		if(typeof payload[key] !== 'string') continue;
		const val = payload[key].trim();
		if(val === '')
		{
			payload[key] = null;
		}
		else if(key === 'rent_date' || key === 'last_to')
		{
			payload[key] = formatInputDate(val);
		}
	}
	try
	{
		const response = await fetch(url,
		{
			method: method,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		if(response.ok)
		{
			editingId = null;
			modal.close();
			addForm.reset();
			currentData = await loadData(activeTab);
			buildFiltersMenu(currentData, currentKeys);
			render();
		}
		else
		{
			alert('не вдалось зберегти запис');
		}
	}
	catch
	{
		alert('Помилка з\'єднання з сервером');
	}
});

columnsList.addEventListener('change', () =>
{
	const checkedBoxes = columnsList.querySelectorAll('input[type="checkbox"]:checked');
	visibleKeys = Array.from(checkedBoxes).map(cb => cb.value);
	render();
});

filtersList.addEventListener('change', (event) =>
{
	const key = event.target.dataset.filterKey;
	if(!key) return;
	const checked = filtersList.querySelectorAll(`input[data-filter-key="${key}"]:checked`);
	activeFilters[key] = Array.from(checked).map(cb => cb.value);;
	render();
});

searchInput.addEventListener('input', () =>
{
	render();
});

tableBody.addEventListener('contextmenu', (event) =>
{
	const tr = event.target.closest('tr');
	if (!tr || !tr.dataset.id) return;
	event.preventDefault();
	selectedRowId = tr.dataset.id;
	contextMenu.style.left = `${event.clientX}px`;
	contextMenu.style.top = `${event.clientY}px`;
	contextMenu.style.display = 'block';
});

document.addEventListener('click', () =>
{
	contextMenu.style.display = 'none';
});

ctxDeleteBtn.addEventListener('click', async () =>
{
	if (!selectedRowId || !activeTab) return;
	if (!confirm('Видалити цей запис?')) return;
	try
	{
		const response = await fetch(`/api/${activeTab}/${selectedRowId}`,
		{
			method: 'DELETE'
		});
		if (response.ok)
		{
			currentData = await loadData(activeTab);
			buildFiltersMenu(currentData, currentKeys);
			render();
		}
		else
		{
			alert('Помилка: не вдалось видалити запис');
		}
	}
	catch
	{
		alert('Помилка з\єднання з сервером');
	}
});

ctxEditBtn.addEventListener('click', async () =>
{
	if (!selectedRowId || !activeTab) return;
	editingId = selectedRowId;
	const rowData = currentData.find(r => String(Object.values(r)[0]) === String(editingId));
	await openFormModal(rowData);
});

