const express = require('express');
const database = require('better-sqlite3');
const path = require('path');

const app = express();
const port = 8888;

const db = new database(`./data/workshop.db`);
db.pragma('foreign_keys = ON');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req,res) => {res.redirect('/home');});

app.get('/home', (req,res) =>
{
	res.send('home page');
});

app.get('/api/details', (req, res) =>
{
	res.json(db.prepare('select * from details').all());
	
});

app.get('/api/guns', (req,res) =>
{
	console.log("get request received at /api/guns");
	res.json(db.prepare('select * from guns').all());
});

app.get('/api/guns-configuration', (req, res) => {
  const rows = db.prepare(`select guns.gun_id, guns.gun_pid,
  max(case when details.type = 'motor' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as motor,
  max(case when details.type = 'spring' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as spring,
  max(case when details.type = 'piston' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as piston,
  max(case when details.type = 'piston-head' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as piston_head,
  max(case when details.type = 'nozzle' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as nozzle,
  max(case when details.type = 'hop-up_rubber' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as hopup_rubber,
  max(case when details.type = 'bushing' then trim(coalesce(details.producer, '') || ' ' || coalesce(details.model, '')) end) as bushing,
  max(case when details.type = 'mosfet' then '+' end) as mosfet
  from guns
  left join gun_components on guns.gun_id = gun_components.gun_id
  left join details on gun_components.detail_id = details.detail_id
  group by guns.gun_id;`).all();
  res.json(rows);
});


app.get('/api/rent', (req, res) => {
  const rows = db.prepare(`select rent.rent_id, rent.rent_date, group_concat(guns.gun_pid,', ') as rented_guns, rent.bbs_used, rent.breakdowns, rent.losses
  from rent
  left join rental_guns on rent.rent_id = rental_guns.rent_id
  left join guns on guns.gun_id = rental_guns.gun_id
  group by rent.rent_id
  order by rent.rent_date desc;`).all();
  res.json(rows);
});

app.get('/api/repairs', (req, res) =>
{
	res.json(db.prepare('select repair_id, client_number, gun_model, status, issue from repairs').all());
});

app.get('/api/config-options', (req,res) =>
{
	const guns = db.prepare('select gun_id, gun_pid from guns where gun_id not in (select distinct gun_id from gun_components)').all();
	const details = db.prepare('select * from details').all();
	res.json({guns, details});
});

app.post('/api/repairs', (req,res) =>
{
	const stmt = db.prepare(`insert into repairs (client_number, gun_model, issue, status) values(@client_number, @gun_model, @issue, @status)`);
	const info = stmt.run(req.body);
	res.status(201).json({ id: info.lastInsertRowid });
});

app.post('/api/guns', (req,res) =>
{
	const stmt = db.prepare(`insert into guns(gun_pid, model, status, last_to, notes) values(@gun_pid, @model, @status, @last_to, @notes)`);
	const info = stmt.run(req.body);
	res.status(201).json({ id: info.lastInsertRowid });
});

app.post('/api/details', (req,res) =>
{
	const stmt = db.prepare(`insert into details(type, producer, model) values(@type, @producer, @model)`);
	const info = stmt.run(req.body);
	res.status(201).json({ id: info.lastInsertRowid });
});

app.post('/api/guns-configuration', (req,res) =>
{
	const { gun_id, ...parts} = req.body;
	const insertPart = db.prepare(`insert into gun_components(gun_id, detail_id) values(?, ?)`);
	const saveConfig = db.transaction((targetGunId, selectedParts) =>
	{
		for(let detailId of Object.values(selectedParts))
		{
			if(detailId)
			{
				insertPart.run(targetGunId, detailId);
			}
		}
	});
	saveConfig(gun_id, parts);
	res.status(201).json({ status: 'ok' });
});

app.post('/api/rent', (req,res) =>
{
	const {gun_ids, ...rentData} = req.body;
	const insertRent = db.prepare(`insert into rent (rent_date, bbs_used, breakdowns, losses) values (@rent_date, @bbs_used, @breakdowns, @losses)`);
	const insertRentalGun = db.prepare(`insert into rental_guns(rent_id, gun_id) values(?, ?)`);
	const saveRent = db.transaction((data, selectedGuns) =>
	{
		const info = insertRent.run(data);
		const newRentId = info.lastInsertRowid;
		if(Array.isArray(selectedGuns))
		{
			for(let gunId of selectedGuns)
			{
				insertRentalGun.run(newRentId, gunId);
			}
		}
	});
	saveRent(rentData, gun_ids);
	res.status(201).json({ status: 'ok' });
});

app.delete('/api/guns/:id', (req,res) =>
{
	db.prepare('delete from guns where gun_id = ?').run(req.params.id);
	res.json({ status: 'ok' });
});

app.delete('/api/details/:id', (req,res) =>
{
	db.prepare('delete from details where detail_id = ?').run(req.params.id);
	res.json({ status: 'ok' });
});

app.delete('/api/repairs/:id', (req,res) =>
{
	db.prepare('delete from repairs where repair_id = ?').run(req.params.id);
	res.json({ status: 'ok' });
});

app.delete('/api/guns-configuration/:id', (req,res) =>
{
	db.prepare('delete from gun_components where gun_id = ?').run(req.params.id);
	res.json({ status: 'ok' });
});

app.delete('/api/rent/:id', (req,res) =>
{
	const deleteRent = db.transaction((rentId) =>
	{
		db.prepare('delete from rental_guns where rent_id = ?').run(rentId);
		db.prepare('delete from rent where rent_id = ?').run(rentId);
	});
	deleteRent(req.params.id);
	res.json({ status: 'ok' });
});

app.put('/api/guns/:id', (req, res) =>
{
	db.prepare(`update guns set gun_pid = @gun_pid, model = @model, status = @status, last_to = @last_to, notes = @notes where gun_id = @id`).run({...req.body, id: req.params.id });
	res.json({ status: 'ok' });
});

app.put('/api/details/:id', (req,res) =>
{
	db.prepare(`update details set type = @type, producer = @producer, model = @model where detail_id = @id`).run({ ...req.body, id: req.params.id });
	res.json({ status: 'ok' });
});

app.put('/api/repairs/:id', (req,res) =>
{
	db.prepare(`update repairs set client_number = @client_number, gun_model = @gun_model, issue = @issue, status = @status where repair_id = @id`).run({...req.body, id: req.params.id });
  res.json({ status: 'ok' });
});

app.put('/api/guns-configuration/:id', (req,res) =>
{
	const { gun_id, ...parts } = req.body;
	const deleteOld = db.prepare('delete from gun_components where gun_id = ?');
	const insertPart = db.prepare('insert into gun_components (gun_id, detail_id) values (?, ?)');
	const updateConfig = db.transaction((targetGunId, selectedParts) =>
	{
		deleteOld.run(targetGunId);
		for (let detailId of Object.values(selectedParts))
		{
			if (detailId) insertPart.run(targetGunId, detailId);
		}
	});
	updateConfig(req.params.id, parts);
	res.json({ status: 'ok' });
});

app.put('/api/rent/:id', (req,res) =>
{
	const { gun_ids, ...rentData } = req.body;
	const updateRent = db.prepare(`update rent set rent_date = @rent_date, bbs_used = @bbs_used, breakdowns = @breakdowns, losses = @losses where rent_id = @id`);
	const deleteOldGuns = db.prepare('delete from rental_guns where rent_id = ?');
	const insertRentalGun = db.prepare('insert into rental_guns (rent_id, gun_id) values(?, ?)');
	const saveEditRent = db.transaction((rentId, data, selectedGuns) =>
	{
		updateRent.run({ ...data, id: rentId });
		deleteOldGuns.run(rentId);
		if (Array.isArray(selectedGuns))
		{
			for (let gunId of selectedGuns)
			{
				insertRentalGun.run(rentId, gunId);
			}
		}
	});
	saveEditRent(req.params.id, rentData, gun_ids);
	res.json({ status: 'ok' });
});

app.listen(port, ()=>{});
